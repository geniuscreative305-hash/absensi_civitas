"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

interface GeofenceMapProps {
  lat: number;
  lng: number;
  radius: number;
  onPositionChange: (lat: number, lng: number) => void;
}

const PIN_ICON = L.divIcon({
  className: "custom-geofence-pin",
  html: `<div style="width:28px;height:28px;border-radius:9999px;background:#1d4ed8;border:3px solid #ffffff;box-shadow:0 4px 12px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#ffffff;"></div></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

export function GeofenceMap({
  lat,
  lng,
  radius,
  onPositionChange,
}: GeofenceMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const onChangeRef = useRef(onPositionChange);

  useEffect(() => {
    onChangeRef.current = onPositionChange;
  }, [onPositionChange]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView([lat, lng], 16);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap",
    }).addTo(map);

    const marker = L.marker([lat, lng], {
      draggable: true,
      icon: PIN_ICON,
    }).addTo(map);

    const circle = L.circle([lat, lng], {
      color: "#1d4ed8",
      fillColor: "#1d4ed8",
      fillOpacity: 0.16,
      radius,
    }).addTo(map);

    marker.on("dragend", (e) => {
      const pos = (e.target as L.Marker).getLatLng();
      const nextLat = Number(pos.lat.toFixed(7));
      const nextLng = Number(pos.lng.toFixed(7));
      onChangeRef.current(nextLat, nextLng);
    });

    map.on("click", (e: L.LeafletMouseEvent) => {
      const nextLat = Number(e.latlng.lat.toFixed(7));
      const nextLng = Number(e.latlng.lng.toFixed(7));
      onChangeRef.current(nextLat, nextLng);
    });

    mapRef.current = map;
    markerRef.current = marker;
    circleRef.current = circle;

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    const circle = circleRef.current;
    if (!map || !marker || !circle) return;

    marker.setLatLng([lat, lng]);
    circle.setLatLng([lat, lng]);
    circle.setRadius(Math.max(10, radius));
    map.panTo([lat, lng]);
  }, [lat, lng, radius]);

  return (
    <div
      ref={containerRef}
      className="w-full h-56 rounded-xl border border-slate-200 overflow-hidden"
    />
  );
}

