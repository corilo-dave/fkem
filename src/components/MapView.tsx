'use client'

/**
 * Map view — §2.4, §10.5
 * MapLibre GL JS with Azure Maps tiles.
 * Clusters at low zoom, individual pins with decay opacity at high zoom.
 * The Azure Maps key is fetched at mount from /api/config (never in the bundle).
 */
import { useEffect, useRef } from 'react'
import type { Map as MapLibreMap } from 'maplibre-gl'

interface Feature {
  id: string
  caption: string | null
  thumbUrl: string
  imageBlurhash: string | null
  altText: string | null
  neighbourhood: string | null
  createdAt: string
  expiresAt: string
}

interface Props {
  onPinClick?: (feature: Feature) => void
}

function decayOpacity(createdAt: string, expiresAt: string, curve: string): number {
  const now = Date.now()
  const created = new Date(createdAt).getTime()
  const expires = new Date(expiresAt).getTime()
  const total = expires - created
  const elapsed = now - created
  const ratio = Math.min(elapsed / total, 1) // 0 = new, 1 = expired

  if (curve === 'none') return 1
  if (curve === 'exponential') return Math.pow(1 - ratio, 2)
  return 1 - ratio * 0.7 // linear: fade from 1 to 0.3 over lifetime
}

export default function MapView({ onPinClick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    let map: MapLibreMap

    async function init() {
      const [{ Map, NavigationControl, Popup }, configRes] = await Promise.all([
        import('maplibre-gl'),
        fetch('/api/config'),
      ])

      await import('maplibre-gl/dist/maplibre-gl.css')

      const { mapsKey } = await configRes.json()

      map = new Map({
        container: containerRef.current!,
        style: `https://atlas.microsoft.com/map/styles/style?api-version=2023-03-01-preview&tilesetId=microsoft.base.darkgrey&subscription-key=${mapsKey}`,
        center: [0, 20],
        zoom: 2,
      })

      mapRef.current = map

      map.addControl(new NavigationControl(), 'top-right')

      map.on('load', async () => {
        // Load GeoJSON from the API
        const res = await fetch('/api/submissions/map')
        const geojson = await res.json()

        map.addSource('submissions', {
          type: 'geojson',
          data: geojson,
          cluster: true,
          clusterMaxZoom: 12,
          clusterRadius: 50,
        })

        // Cluster circles
        map.addLayer({
          id: 'clusters',
          type: 'circle',
          source: 'submissions',
          filter: ['has', 'point_count'],
          paint: {
            'circle-color': '#e8432d',
            'circle-radius': ['step', ['get', 'point_count'], 16, 10, 22, 50, 28],
            'circle-opacity': 0.85,
          },
        })

        // Cluster count labels
        map.addLayer({
          id: 'cluster-count',
          type: 'symbol',
          source: 'submissions',
          filter: ['has', 'point_count'],
          layout: {
            'text-field': '{point_count_abbreviated}',
            'text-size': 12,
            'text-font': ['Arial Unicode MS Bold'],
          },
          paint: { 'text-color': '#fff' },
        })

        // Individual pins
        map.addLayer({
          id: 'unclustered-point',
          type: 'circle',
          source: 'submissions',
          filter: ['!', ['has', 'point_count']],
          paint: {
            'circle-color': '#e8432d',
            'circle-radius': 6,
            'circle-stroke-width': 1,
            'circle-stroke-color': '#0d0d0d',
          },
        })

        // Click handler for individual pins
        map.on('click', 'unclustered-point', (e) => {
          const feature = e.features?.[0]
          if (!feature?.properties || !e.lngLat) return

          const props = feature.properties as Feature

          new Popup({ closeButton: true, maxWidth: '300px' })
            .setLngLat(e.lngLat)
            .setHTML(
              `<div style="color:#0d0d0d">
                <img src="${props.thumbUrl}" alt="${props.altText ?? ''}"
                     style="width:100%;border-radius:2px;display:block;margin-bottom:8px"/>
                <p style="font-weight:700;font-size:1rem;text-transform:uppercase">${props.caption ?? ''}</p>
                ${props.neighbourhood ? `<p style="font-size:0.8rem;opacity:0.6">${props.neighbourhood}</p>` : ''}
                <a href="/submissions/${props.id}" style="font-size:0.8rem">View</a>
              </div>`
            )
            .addTo(map)

          onPinClick?.(props)
        })

        // Expand clusters on click
        map.on('click', 'clusters', async (e) => {
          const features = map.queryRenderedFeatures(e.point, { layers: ['clusters'] })
          const clusterId = features[0]?.properties?.cluster_id
          if (!clusterId) return
          const source = map.getSource('submissions') as import('maplibre-gl').GeoJSONSource
          const zoom = await source.getClusterExpansionZoom(clusterId)
          map.easeTo({ center: (features[0].geometry as { coordinates: [number, number] }).coordinates, zoom })
        })

        map.on('mouseenter', 'unclustered-point', () => { map.getCanvas().style.cursor = 'pointer' })
        map.on('mouseleave', 'unclustered-point', () => { map.getCanvas().style.cursor = '' })
        map.on('mouseenter', 'clusters', () => { map.getCanvas().style.cursor = 'pointer' })
        map.on('mouseleave', 'clusters', () => { map.getCanvas().style.cursor = '' })
      })
    }

    init().catch(console.error)

    return () => {
      map?.remove()
      mapRef.current = null
    }
  }, [onPinClick])

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: '100%', minHeight: 300 }}
      role="application"
      aria-label="Map of submissions"
    />
  )
}
