import React, { useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, MapPin, Navigation } from "lucide-react";

let mapsLoaded = false;
let mapsLoading = false;
const mapsCallbacks = [];

function loadGoogleMaps(apiKey) {
  return new Promise((resolve) => {
    if (mapsLoaded) return resolve();
    mapsCallbacks.push(resolve);
    if (mapsLoading) return;
    mapsLoading = true;
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places&language=es&region=MX`;
    script.async = true;
    script.onload = () => {
      mapsLoaded = true;
      mapsCallbacks.forEach(cb => cb());
    };
    document.head.appendChild(script);
  });
}

export default function ServiceMap({ address, technicianLat, technicianLng, status }) {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const showTechLocation = status === "tecnico_en_camino" && technicianLat && technicianLng;

  useEffect(() => {
    if (!address) return;

    base44.functions.invoke('getMapsConfig', {}).then(res => {
      const key = res.data?.apiKey;
      if (!key) { setError("Maps no disponible"); setLoading(false); return; }

      loadGoogleMaps(key).then(() => {
        const geocoder = new window.google.maps.Geocoder();
        geocoder.geocode({ address, region: "MX" }, (results, status) => {
          if (status !== "OK" || !results[0]) {
            setError("No se pudo localizar la dirección");
            setLoading(false);
            return;
          }

          const location = results[0].geometry.location;
          const map = new window.google.maps.Map(mapRef.current, {
            center: location,
            zoom: 15,
            disableDefaultUI: true,
            zoomControl: true,
            mapTypeControl: false,
            streetViewControl: false,
            styles: [
              { featureType: "poi", elementType: "labels", stylers: [{ visibility: "off" }] }
            ],
          });
          mapInstanceRef.current = map;

          // Service address marker
          new window.google.maps.Marker({
            position: location,
            map,
            title: "Dirección del servicio",
            icon: {
              path: window.google.maps.SymbolPath.CIRCLE,
              scale: 10,
              fillColor: "#2563EB",
              fillOpacity: 1,
              strokeColor: "#fff",
              strokeWeight: 3,
            },
          });

          // Technician marker
          if (showTechLocation) {
            const techPos = { lat: technicianLat, lng: technicianLng };
            new window.google.maps.Marker({
              position: techPos,
              map,
              title: "Técnico",
              icon: {
                path: window.google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
                scale: 6,
                fillColor: "#10B981",
                fillOpacity: 1,
                strokeColor: "#fff",
                strokeWeight: 2,
                rotation: 0,
              },
            });

            // Fit bounds to show both markers
            const bounds = new window.google.maps.LatLngBounds();
            bounds.extend(location);
            bounds.extend(techPos);
            map.fitBounds(bounds);
          }

          setLoading(false);
        });
      });
    }).catch(() => {
      setError("Error al cargar el mapa");
      setLoading(false);
    });
  }, [address, technicianLat, technicianLng]);

  if (error) return null;

  return (
    <div className="rounded-2xl overflow-hidden border border-gray-100 bg-gray-50">
      {loading && (
        <div className="h-48 flex items-center justify-center">
          <Loader2 className="w-5 h-5 text-gray-400 animate-spin" />
        </div>
      )}
      <div ref={mapRef} style={{ height: loading ? 0 : 220 }} />
      {!loading && (
        <div className="px-4 py-3 flex items-start gap-2 text-xs text-gray-500 border-t border-gray-100">
          <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#2563EB]" />
          <span>{address}</span>
          {showTechLocation && (
            <span className="ml-auto flex items-center gap-1 text-green-600 font-semibold shrink-0">
              <Navigation className="w-3.5 h-3.5" />
              Técnico en camino
            </span>
          )}
        </div>
      )}
    </div>
  );
}