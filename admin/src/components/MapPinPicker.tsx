"use client";

import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    __googleMapsLoading?: Promise<void>;
  }
}

const GOOGLE_MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

let mapsLoadPromise: Promise<void> | null = null;

function loadGoogleMaps(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (mapsLoadPromise) return mapsLoadPromise;
  if (!GOOGLE_MAPS_KEY) return Promise.resolve();

  mapsLoadPromise = new Promise<void>((resolve, reject) => {
    if (window.google?.maps) {
      resolve();
      return;
    }
    const existing = document.querySelector(
      'script[data-google-maps-loader]'
    ) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("google maps script failed")));
      return;
    }
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${GOOGLE_MAPS_KEY}&libraries=places&v=weekly`;
    script.async = true;
    script.defer = true;
    script.dataset.googleMapsLoader = "true";
    script.addEventListener("load", () => resolve());
    script.addEventListener("error", () => reject(new Error("google maps script failed")));
    document.head.appendChild(script);
  });
  return mapsLoadPromise;
}

type LatLng = { lat: number; lng: number };

type Props = {
  center: LatLng;
  radiusM: number;
  onChange: (next: LatLng) => void;
};

export function MapPinPicker({ center, radiusM, onChange }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const markerRef = useRef<google.maps.Marker | null>(null);
  const circleRef = useRef<google.maps.Circle | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!GOOGLE_MAPS_KEY) {
      setReady(false);
      return;
    }
    let cancelled = false;
    loadGoogleMaps()
      .then(() => {
        if (cancelled) return;
        setReady(true);
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready || !containerRef.current || !window.google) return;
    const map = new window.google.maps.Map(containerRef.current, {
      center,
      zoom: 17,
      mapTypeControl: false,
      streetViewControl: false,
    });
    mapRef.current = map;
    const marker = new window.google.maps.Marker({
      position: center,
      map,
      draggable: true,
    });
    markerRef.current = marker;
    const circle = new window.google.maps.Circle({
      strokeColor: "#6c8cff",
      strokeOpacity: 0.8,
      strokeWeight: 2,
      fillColor: "#6c8cff",
      fillOpacity: 0.15,
      map,
      center,
      radius: radiusM,
    });
    circleRef.current = circle;

    map.addListener("click", (e: google.maps.MapMouseEvent) => {
      if (!e.latLng) return;
      const next = { lat: e.latLng.lat(), lng: e.latLng.lng() };
      marker.setPosition(next);
      circle.setCenter(next);
      onChange(next);
    });
    marker.addListener("dragend", () => {
      const pos = marker.getPosition();
      if (!pos) return;
      const next = { lat: pos.lat(), lng: pos.lng() };
      circle.setCenter(next);
      onChange(next);
    });
  }, [ready, onChange]);

  useEffect(() => {
    if (circleRef.current) circleRef.current.setRadius(radiusM);
  }, [radiusM]);

  useEffect(() => {
    if (markerRef.current) markerRef.current.setPosition(center);
    if (circleRef.current) circleRef.current.setCenter(center);
  }, [center]);

  if (!GOOGLE_MAPS_KEY) {
    return (
      <div className="rounded-md border border-dashed border-[color:var(--border)] p-3 text-xs text-[color:var(--muted)]">
        <p className="font-medium text-[color:var(--text)]">Map preview disabled</p>
        <p className="mt-1">
          Set <code>NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> in <code>admin/.env.local</code> to
          enable a clickable map for picking the site center.
        </p>
        <p className="mt-1">
          You can still enter the latitude and longitude manually in the form.
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-md border border-red-500/30 bg-red-900/20 p-3 text-xs text-red-300">
        Failed to load Google Maps: {error}. Use the number inputs to enter lat/lng manually.
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="h-72 w-full rounded-md border border-[color:var(--border)]"
    />
  );
}
