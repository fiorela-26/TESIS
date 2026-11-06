"use client";

import { MapContainer, TileLayer, Marker, Popup, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";

const icon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

const iconRojo = L.icon({
  iconUrl: "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png",
  shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

interface PuntoMapa {
  id: number;
  nombre: string;
  latitud: number;
  longitud: number;
  tieneInfraccion?: boolean;
}

function LocationMarker({ 
  posicion, 
  setPosicion 
}: { 
  posicion: { lat: number; lng: number } | null; 
  setPosicion: (pos: { lat: number; lng: number }) => void 
}) {
  const map = useMapEvents({
    click(e) {
      setPosicion(e.latlng);
      map.flyTo(e.latlng, map.getZoom());
    },
  });

  return posicion === null ? null : <Marker position={posicion} icon={icon} />;
}

export default function MapaSelector({ 
  latitud, 
  longitud, 
  onChange,
  puntos = [],
  readOnly = false
}: { 
  latitud?: number | null; 
  longitud?: number | null; 
  onChange: (lat: number, lng: number) => void;
  puntos?: PuntoMapa[];
  readOnly?: boolean;
}) {
  const primerPunto = puntos.find(p => p.latitud && p.longitud);
  const defaultCenter = { lat: -12.0463, lng: -77.0427 };
  const centro = primerPunto 
    ? { lat: primerPunto.latitud, lng: primerPunto.longitud } 
    : (latitud && longitud ? { lat: latitud, lng: longitud } : defaultCenter);

  const posicionInicial = latitud && longitud ? { lat: latitud, lng: longitud } : null;

  return (
    <div className="h-full w-full rounded-lg overflow-hidden relative z-0">
      <MapContainer 
        center={centro} 
        zoom={14} 
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        
        {!readOnly && (
          <LocationMarker 
            posicion={posicionInicial} 
            setPosicion={(pos) => onChange(pos.lat, pos.lng)} 
          />
        )}

        {readOnly && puntos.map(p => {
          if (!p.latitud || !p.longitud) return null;
          return (
            <Marker 
              key={p.id} 
              position={{ lat: p.latitud, lng: p.longitud }} 
              icon={p.tieneInfraccion ? iconRojo : icon}
            >
              <Popup>
                <strong>{p.nombre}</strong><br/>
                {p.tieneInfraccion ? "⚠️ Infracción reciente" : "✅ Sin novedades"}
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}