import { useEffect } from 'react'
import { divIcon } from 'leaflet'
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import type { Coords } from './types'

export type FootprintPin = { key: string; name: string; coords: Coords; mark: 'been' | 'wish' }

const icons = {
  been: divIcon({ html: '<span class="fp-pin is-been"></span>', className: 'fp-pin-icon', iconSize: [18, 18], iconAnchor: [9, 9] }),
  wish: divIcon({ html: '<span class="fp-pin is-wish">♥</span>', className: 'fp-pin-icon', iconSize: [20, 20], iconAnchor: [10, 10] }),
}

function Fit({ points }: { points: Coords[] }) {
  const map = useMap()
  const fingerprint = points.map((point) => `${point.lat.toFixed(2)},${point.lng.toFixed(2)}`).join('|')
  useEffect(() => {
    if (points.length >= 2) map.fitBounds(points.map((point) => [point.lat, point.lng] as [number, number]), { padding: [48, 48], maxZoom: 6 })
    else if (points.length === 1) map.setView([points[0].lat, points[0].lng], 4)
    else map.setView([22, 20], 1)
  }, [map, fingerprint])
  return null
}

/** World map of where the traveller has been (filled pins joined in visit order) and wants to go (hearts). */
export default function FootprintMap({ pins, route, onSelect }: { pins: FootprintPin[]; route: Coords[]; onSelect: (key: string) => void }) {
  return <MapContainer className="fp-map-canvas" center={[22, 20]} zoom={1} minZoom={1} worldCopyJump scrollWheelZoom={false} attributionControl>
    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" opacity={0.85} />
    <Fit points={pins.map((pin) => pin.coords)} />
    {route.length > 1 && <Polyline positions={route.map((point) => [point.lat, point.lng] as [number, number])} pathOptions={{ color: '#3b2f2a', weight: 2.5, dashArray: '6 7', opacity: 0.75 }} />}
    {pins.map((pin) => <Marker key={pin.key} position={[pin.coords.lat, pin.coords.lng]} icon={icons[pin.mark]} zIndexOffset={pin.mark === 'been' ? 100 : 0} eventHandlers={{ click: () => onSelect(pin.key) }} title={pin.name} alt={pin.name}>
      <Tooltip direction="top" offset={[0, -8]}>{pin.name}</Tooltip>
    </Marker>)}
  </MapContainer>
}
