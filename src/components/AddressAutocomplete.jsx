import React, { useEffect, useRef, useState } from "react";
import { MapPin, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";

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

export default function AddressAutocomplete({ value, onChange, placeholder = "Escribe tu dirección", className = "", onPlaceSelected }) {
  const inputRef = useRef(null);
  const autocompleteRef = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    base44.functions.invoke('getMapsConfig', {}).then(res => {
      const key = res.data?.apiKey;
      if (!key) return;
      loadGoogleMaps(key).then(() => setReady(true));
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!ready || !inputRef.current) return;
    if (autocompleteRef.current) return;

    autocompleteRef.current = new window.google.maps.places.Autocomplete(inputRef.current, {
      types: ["geocode"],
      componentRestrictions: { country: "mx" },
      fields: ["formatted_address", "geometry", "address_components", "name"],
    });

    const ensureGeometry = (place, cb) => {
      if (place?.geometry?.location) return cb(place);
      const addr = place?.formatted_address || place?.name || "";
      if (!addr || !window.google?.maps?.Geocoder) return cb(place);
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ address: addr, componentRestrictions: { country: "mx" } }, (results, status) => {
        if (status === "OK" && results?.[0]?.geometry?.location) {
          cb({
            ...place,
            geometry: results[0].geometry,
            address_components: results[0].address_components || place?.address_components,
            formatted_address: place?.formatted_address || results[0].formatted_address,
          });
        } else {
          cb(place);
        }
      });
    };

    autocompleteRef.current.addListener("place_changed", () => {
      const place = autocompleteRef.current.getPlace();
      const addr = place?.formatted_address || place?.name || "";
      if (addr) onChange(addr);
      ensureGeometry(place, (resolved) => {
        if (onPlaceSelected && (resolved?.geometry || resolved?.address_components || resolved?.name)) {
          onPlaceSelected(resolved);
        }
      });
    });
  }, [ready]);

  return (
    <div className="relative">
      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none z-10" />
      <input
        ref={inputRef}
        type="text"
        defaultValue={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full h-12 pl-9 pr-4 rounded-xl border border-input bg-background text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${className}`}
      />
      {!ready && (
        <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-300 animate-spin" />
      )}
    </div>
  );
}