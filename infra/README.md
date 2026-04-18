# FKEM Infrastructure

Bicep modules for the FKEM Azure infrastructure. Three environments: `dev`, `staging`, `prod` — each in its own resource group, Key Vault, and storage account. Deployed via GitHub Actions with OIDC federated credentials (no stored secrets).

---

## Prerequisites

| Tool | Version | Install |
|---|---|---|
| Azure CLI | ≥ 2.61 | `winget install Microsoft.AzureCLI` |
| Bicep CLI | latest | `az bicep install` |
| GitHub CLI | ≥ 2.40 | `winget install GitHub.cli` |

Verify:
```bash
az --version
bicep --version
gh --version
```

---

## Naming conventions

The spec (§3.1) does not define an explicit naming table. The following conventions are used consistently throughout the modules:

| Resource type | Pattern | Example |
|---|---|---|
| Resource group | `rg-fkem-{env}` | `rg-fkem-prod` |
| Log Analytics workspace | `log-fkem-{env}` | `log-fkem-prod` |
| Application Insights | `appi-fkem-{env}` | `appi-fkem-prod` |
| Key Vault | `kv-fkem-{env}-{6-char-suffix}` | `kv-fkem-prod-a1b2c3` |
| Storage account | `fkem{short-env}{8-char-suffix}` | `fkemprd1a2b3c4d` |
| SQL Server | `sql-fkem-{env}-{6-char-suffix}` | `sql-fkem-prod-a1b2c3` |
| SQL Database | `fkem-{env}` | `fkem-prod` |
| Container Registry | `fkem{short-env}{8-char-suffix}` | `fkemprd1a2b3c4d` |
| Azure Maps account | `maps-fkem-{env}` | `maps-fkem-prod` |
| Container Apps Environment | `cae-fkem-{env}` | `cae-fkem-prod` |
| Container App | `ca-fkem-{env}` | `ca-fkem-prod` |
| Front Door profile | `afd-fkem-{env}` | `afd-fkem-prod` |
| Front Door endpoint | `fkem-{env}-{8-char-suffix}` | `fkem-prod-1a2b3c4d` |
| WAF policy | `wafFkem{env}` | `wafFkemprod` |

**Short environment codes:** `dev` → `dev`, `staging` → `stg`, `prod` → `prd`

**Unique suffixes** are derived deterministically from `uniqueString(subscriptionId, environmentName)` so they are stable across redeployments. Running the same Bicep against the same subscription always produces the same suffix.

---

## Bootstrap — one-time setup

### 1. Create the Azure App Registration

```bash
# Create the service principal FKEM will use for all CI/CD operations
az ad app create --display-name "fkem-github-actions"

# Note the appId (client ID) from the output
APP_ID=$(az ad app list --display-name "fkem-github-actions" --query "[0].appId" -o tsv)
echo "Client ID: $APP_ID"

# Create the service principal
az ad sp create --id $APP_ID
SP_ID=$(az ad sp show --id $APP_ID --query id -o tsv)
```

### 2. Add federated credentials (one per GitHub Environment)

```bash
REPO="corilo-dave/fkem"

# development environment (triggered on push to main)
az ad app federated-credential create --id $APP_ID --parameters '{
  "name": "fkem-development",
  "issuer": "https://token.actions.githubusercontent.com",
  "subject": "repo:'"$REPO"':environment:development",
  "audiences": ["api://AzureADTokenExchange"]
}'

# staging environment (triggered on v*-rc* tags)
az ad app federated-credential create --id $APP_ID --parameters '{
  "name": "fkem-staging",
  "issuer": "https://token.actions.githubusercontent.com",
  "subject": "repo:'"$REPO"':environment:staging",
  "audiences": ["api://AzureADTokenExchange"]
}'

# production environment (triggered on stable v* tags, after manual approval)
az ad app federated-credential create --id $APP_ID --parameters '{
  "name": "fkem-production",
  "issuer": "https://token.actions.githubusercontent.com",
  "subject": "repo:'"$REPO"':environment:production",
  "audiences": ["api://AzureADTokenExchange"]
}'
```

### 3. Grant subscription-level Contributor

The service principal needs Contributor on the subscription (to create resource groups and all resources within them) plus User Access Administrator (to write RBAC role assignments).

```bash
SUBSCRIPTION_ID="a2812da7-0182-4473-b20b-5ff7c8167f3e"
TENANT_ID=$(az account show --query tenantId -o tsv)

export MSYS_NO_PATHCONV=1

az role assignment create \
  --assignee $SP_ID \
  --role "Contributor" \
  --scope "/subscriptions/$SUBSCRIPTION_ID"

az role assignment create \
  --assignee $SP_ID \
  --role "User Access Administrator" \
  --scope "/subscriptions/$SUBSCRIPTION_ID"
```

> **Why User Access Administrator?** The Bicep modules assign `AcrPull`, `Key Vault Secrets User`, and `Storage Blob Data Contributor` to the Container App's managed identity. Writing role assignments requires this role. A tighter alternative is a custom role scoped to only those three built-in role IDs — acceptable to add post-MVP.

### 4. Configure GitHub Environments and secrets

```bash
# Create GitHub Environments
gh api repos/corilo-dave/fkem/environments/development --method PUT
gh api repos/corilo-dave/fkem/environments/staging --method PUT
gh api repos/corilo-dave/fkem/environments/production --method PUT \
  --field wait_timer=0  # set required_reviewers in the GitHub UI

# Set secrets (same values for all environments; set per-environment for isolation)
gh secret set AZURE_CLIENT_ID       --body "$APP_ID"
gh secret set AZURE_TENANT_ID       --body "$TENANT_ID"
gh secret set AZURE_SUBSCRIPTION_ID --body "$SUBSCRIPTION_ID"

# SQL admin password — generate a strong one, store it somewhere safe
SQL_PASSWORD=$(openssl rand -base64 32 | tr -d '=/+' | head -c 40)
gh secret set SQL_ADMIN_PASSWORD --body "$SQL_PASSWORD"
echo "SQL password (store this): $SQL_PASSWORD"
```

Configure the `production` environment's required reviewers in the GitHub UI:
**Settings → Environments → production → Required reviewers → add yourself**

### 5. First deployment (dev)

```bash
# Login interactively for the first manual deploy
az login
az account set --subscription "a2812da7-0182-4473-b20b-5ff7c8167f3e"

# The password is read from SQL_ADMIN_PASSWORD env var via readEnvironmentVariable() in the param file
export SQL_ADMIN_PASSWORD="<your-sql-password>"

# Validate (what-if)
az deployment sub what-if \
  --name "fkem-dev-bootstrap" \
  --location westus2 \
  --template-file infra/main.bicep \
  --parameters infra/parameters/dev.bicepparam

# Deploy
az deployment sub create \
  --name "fkem-dev-bootstrap" \
  --location westus2 \
  --template-file infra/main.bicep \
  --parameters infra/parameters/dev.bicepparam
```

After the first deployment succeeds, subsequent deploys run automatically via GitHub Actions.

---

## Deploying

| What | How |
|---|---|
| Deploy to dev | Merge a PR to `main` |
| Deploy to staging | Push a tag matching `v*-rc*` (e.g. `v0.1-rc1`) |
| Deploy to prod | Push a tag matching `v*` without `-rc` (e.g. `v0.1`), then approve in GitHub Actions |
| Preview changes | Open a PR — the pipeline posts a Bicep what-if diff as a comment |
| Manual deploy | `az deployment sub create ...` (see above) |

---

## Module reference

| Module | Resources deployed |
|---|---|
| `monitoring.bicep` | Log Analytics workspace, Application Insights |
| `keyvault.bicep` | Key Vault (RBAC model, soft-delete 90d) |
| `storage.bicep` | Storage account, 3 blob containers, lifecycle policy |
| `database.bicep` | Azure SQL server, database (Basic/5 DTU), 7-day backup retention |
| `registry.bicep` | Azure Container Registry (admin disabled, anonymous pull off) |
| `maps.bicep` | Azure Maps account (Gen2 S0, pay-per-use) |
| `ai-services.bicep` | **Nothing** — scaffolded for v0.2, all resources commented out |
| `app.bicep` | Container Apps Environment (Consumption), Container App, system-assigned managed identity |
| `network.bicep` | Front Door Standard profile, endpoint, origin group, WAF policy (DefaultRuleSet 2.1 + BotManager 1.0), security policy |

---

## Secrets in Key Vault

After each deployment, the following secrets are written to the environment's Key Vault:

| Secret name | Value |
|---|---|
| `sql-connection-string` | Full ADO.NET connection string for the Azure SQL database |
| `sql-admin-password` | SQL administrator password (for rotation reference) |
| `azure-maps-key` | Azure Maps account primary key |
| `storage-account-name` | Storage account name (app builds blob URIs from this) |

The Container App reads these via its managed identity (`Key Vault Secrets User` role). No secrets appear as plaintext environment variables.

---

## RBAC assignments

Three role assignments are created by `main.bicep` after the Container App is deployed:

| Principal | Role | Scope |
|---|---|---|
| Container App managed identity | `AcrPull` | Container Registry |
| Container App managed identity | `Key Vault Secrets User` | Key Vault |
| Container App managed identity | `Storage Blob Data Contributor` | Storage Account |

---

## Assumptions made

1. **Single Azure subscription** shared across all three environments, identified by resource groups. Multi-subscription isolation is a future hardening option.
2. **SQL authentication** used in v0.0 for bootstrap simplicity. Migrate to Entra-only authentication in v0.1 (`Microsoft.Data.SqlClient` with `ActiveDirectoryManagedIdentity` mode).
3. **Storage network access** is open in v0.0. Lock to Container Apps egress IPs or a VNet in v0.1.
4. **Key Vault network access** is open in v0.0. Same hardening path as storage.
5. **Container App placeholder image** (`mcr.microsoft.com/azuredocs/containerapps-helloworld:latest`) is used in v0.0. Replaced with the real Next.js image in v0.1.
6. **Front Door health probe** uses `GET /` in v0.0. Update to `HEAD /api/health` in v0.1.
7. **Single service principal** is used for all three environments. Acceptable for a solo-operated product; isolate per-environment in a team setting.
8. **AI Services module** deploys no resources in v0.0. Uncomment the resource block in `ai-services.bicep` when v0.2 begins. Verify GPT-4o quota availability in `westus2` before enabling.
9. **Azure Maps SKU** is Gen2 S0 (pay-per-transaction). There is no free tier; first 1,000 transactions/month are billed at standard rates.

---

## Disaster recovery (§5.6)

### Database (Azure SQL)

- **RPO:** ~5 minutes — Azure SQL automated transaction-log backups run continuously.
- **RTO target:** < 2 hours (solo operator, no on-call rotation).
- **7-day point-in-time restore window** configured in all environments.
- **Annual restore drill:** once per year, restore production DB to a temporary instance and verify data integrity. Steps:

```bash
# 1. Identify the restore point (use a timestamp within the 7-day window)
RESTORE_POINT="2026-04-17T12:00:00Z"
SOURCE_DB="fkem-prod"
SOURCE_SERVER=$(az sql server list -g rg-fkem-prod --query "[0].name" -o tsv)

# 2. Restore to a temporary database on the same server
az sql db restore \
  --resource-group rg-fkem-prod \
  --server $SOURCE_SERVER \
  --name "fkem-prod-drillrestore" \
  --source-database $SOURCE_DB \
  --time $RESTORE_POINT

# 3. Verify row counts and spot-check data integrity against known values
# (connect with the SQL admin credentials from Key Vault)

# 4. Drop the temporary database when done
az sql db delete \
  --resource-group rg-fkem-prod \
  --server $SOURCE_SERVER \
  --name "fkem-prod-drillrestore" \
  --yes
```

### Blob Storage

- **Production:** GRS (geo-redundant) — Azure replicates to a secondary region automatically.
- **Dev / staging:** LRS — no geo-replication.
- **Soft-delete:** 14-day retention on blobs and containers. Accidentally purged images can be recovered within the window via `az storage blob undelete`.
- **No additional backup process required** per §5.6 — GRS provides sufficient regional failover durability.

### Infrastructure state

- Source of truth is the Git repository and Bicep modules. If infrastructure state is lost, re-run `az deployment sub create` from `main`. All secrets survive in Key Vault (soft-delete 90-day retention, purge protection enabled in prod).

### Key Vault secrets

- Soft-delete enabled in all environments (90-day retention).
- Purge protection enabled in **prod only** — prevents force-deletion of the vault during the retention window.
- If a secret is accidentally deleted, recover with:

```bash
az keyvault secret recover \
  --vault-name <kv-name> \
  --name <secret-name>
```
