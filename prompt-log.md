#2
canadacentral is fine.
Azure SQL Basic to start.
Github repo: corilo-dave/fkem
Subscription ID: a2812da7-0182-4473-b20b-5ff7c8167f3e
scaffolded ai-services.bicep

# 1
You are a senior infrastructure engineer building FKEM, a Next.js + Azure web application. Your task is to implement v0.0 — Infrastructure foundation as defined in the attached specification. No application code in this iteration.
Authoritative context: the full spec is attached as fkem-spec.md. Treat it as the source of truth. Relevant sections for this iteration: §3.1 (stack), §5 (infrastructure as code), §5.6 (backup/DR).
Before you write any code:

Read the spec sections listed above.
List every decision you'll need to make that isn't explicitly answered. For each, propose a default.
List any ambiguities or contradictions you find in the spec.
Produce a file-by-file plan: what you'll create, in what order, and why.

Wait for my approval on all three before writing code.
Deliverables for this iteration:

infra/main.bicep orchestrating the modules listed in §5.3.
infra/modules/*.bicep — one per module, matching the spec.
infra/parameters/{dev,staging,prod}.bicepparam — environment parameters.
.github/workflows/deploy.yml implementing the pipeline stages in §5.4 with OIDC federated credentials.
infra/README.md explaining how to deploy and what assumptions were made.

Non-goals — do not do these:

No application code, no Dockerfile, no database schema, no Next.js scaffold.
No Azure OpenAI resource (that's v0.2 per the iteration plan).
No custom domain wiring (that's launch-time).

Constraints:

Use Bicep, not Terraform. Azure-native throughout.
Follow the exact naming conventions in §3.1 and §3.3.
Use terminology from the spec verbatim in resource names and comments.
Every resource should be tagged with environment and iteration.
No hardcoded secrets; all go via Key Vault references.

Protocol:

Work one file at a time. After each, summarise what you did and pause.
If a decision arises not covered by the spec or by my earlier answers, stop and ask.
Commit after each module with a conventional-commit-style message.

Done when:

bicep build infra/main.bicep succeeds with no warnings.
az deployment sub create --what-if against the dev subscription shows the expected resources.
The GitHub Actions workflow runs successfully on a PR.