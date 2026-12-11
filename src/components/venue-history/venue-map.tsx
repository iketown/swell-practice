"use client";

import "mapbox-gl/dist/mapbox-gl.css";

import mapboxgl, { type GeoJSONSource, type MapMouseEvent } from "mapbox-gl";
import type { FeatureCollection, Point } from "geojson";
import { useEffect, useRef } from "react";

import {
  formatShowDate,
  placeLabel,
  type VenueAct,
  type VenueRow,
} from "@/lib/venue-history/domain";

const defaultView = { center: [-96, 38] as [number, number], zoom: 3.3 };
const typeColors = { public: "#1B6B7A", private: "#FF7350" } as const;

type Props = {
  token: string;
  rows: VenueRow[];
  acts: VenueAct[];
  selectedId: string | null;
  fitKey: string;
  picking: boolean;
  onSelect: (id: string | null) => void;
  onPick: (point: { lat: number; lng: number }) => void;
};

function toGeoJson(rows: VenueRow[]): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: rows
      .filter((row) => row.venue.lat !== null && row.venue.lng !== null)
      .map((row) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [row.venue.lng!, row.venue.lat!] },
        properties: {
          id: row.venue.id,
          count: row.shows.length,
          type: row.primaryType ?? "public",
          approx: row.venue.precision !== "exact",
        },
      })),
  };
}

function popupNode(row: VenueRow, acts: VenueAct[]) {
  const actName = new Map(acts.map((act) => [act.id, act.name]));
  const root = document.createElement("div");
  root.className = "venue-popup";
  const title = document.createElement("strong");
  title.textContent = row.venue.name;
  const place = document.createElement("div");
  place.className = "venue-popup-place";
  place.textContent = placeLabel(row.venue) + (row.venue.precision === "exact" ? "" : " · location approximate");
  const list = document.createElement("ul");
  const multiAct = new Set(row.shows.map((show) => show.actId)).size > 1;
  for (const show of row.shows.slice(0, 12)) {
    const item = document.createElement("li");
    item.textContent = formatShowDate(show.date) + (multiAct ? ` · ${actName.get(show.actId) ?? show.actId}` : "");
    list.append(item);
  }
  root.append(title, place, list);
  if (row.shows.length > 12) {
    const more = document.createElement("div");
    more.className = "venue-popup-place";
    more.textContent = `+${row.shows.length - 12} more in the list`;
    root.append(more);
  }
  if (!row.shows.length) {
    const none = document.createElement("div");
    none.className = "venue-popup-place";
    none.textContent = "No dates yet";
    root.append(none);
  }
  return root;
}

export function VenueMap({ token, rows, acts, selectedId, fitKey, picking, onSelect, onPick }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const popup = useRef<mapboxgl.Popup | null>(null);
  const loaded = useRef(false);
  const flownTo = useRef("");
  const latest = useRef({ rows, acts, picking, onSelect, onPick });
  useEffect(() => {
    latest.current = { rows, acts, picking, onSelect, onPick };
  });

  // Create the map once.
  useEffect(() => {
    if (!container.current || !token) return;
    mapboxgl.accessToken = token;
    const instance = new mapboxgl.Map({
      container: container.current,
      style: "mapbox://styles/mapbox/light-v11",
      center: defaultView.center,
      zoom: defaultView.zoom,
      attributionControl: true,
    });
    map.current = instance;
    instance.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-right");
    instance.addControl(new mapboxgl.FullscreenControl(), "top-right");

    instance.on("load", () => {
      instance.addSource("venues", {
        type: "geojson",
        data: toGeoJson(latest.current.rows),
        cluster: true,
        clusterMaxZoom: 8,
        clusterRadius: 36,
        clusterProperties: { shows: ["+", ["get", "count"]] },
      });
      instance.addLayer({
        id: "clusters",
        type: "circle",
        source: "venues",
        filter: ["has", "point_count"],
        paint: {
          "circle-color": "#1B6B7A",
          "circle-opacity": 0.85,
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2,
          "circle-radius": ["step", ["get", "point_count"], 14, 10, 18, 50, 24, 150, 30],
        },
      });
      instance.addLayer({
        id: "cluster-count",
        type: "symbol",
        source: "venues",
        filter: ["has", "point_count"],
        layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": 12, "text-font": ["DIN Pro Medium", "Arial Unicode MS Bold"] },
        paint: { "text-color": "#ffffff" },
      });
      instance.addLayer({
        id: "venue-points",
        type: "circle",
        source: "venues",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": ["match", ["get", "type"], "private", typeColors.private, typeColors.public],
          "circle-radius": ["interpolate", ["linear"], ["get", "count"], 1, 6, 5, 9, 15, 13],
          "circle-stroke-color": ["case", ["get", "approx"], "#2C2A28", "#ffffff"],
          "circle-stroke-width": ["case", ["get", "approx"], 1, 1.5],
          "circle-stroke-opacity": ["case", ["get", "approx"], 0.45, 1],
        },
      });
      instance.addLayer({
        id: "venue-selected",
        type: "circle",
        source: "venues",
        filter: ["==", ["get", "id"], ""],
        paint: { "circle-radius": 16, "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#2C2A28", "circle-stroke-width": 2.5 },
      });

      instance.on("click", "clusters", (event) => {
        const feature = event.features?.[0];
        if (!feature || latest.current.picking) return;
        const source = instance.getSource("venues") as GeoJSONSource;
        source.getClusterExpansionZoom(feature.properties?.cluster_id, (error, zoom) => {
          if (error || zoom == null) return;
          instance.easeTo({ center: (feature.geometry as Point).coordinates as [number, number], zoom });
        });
      });
      instance.on("click", "venue-points", (event) => {
        if (latest.current.picking) return;
        const id = event.features?.[0]?.properties?.id;
        if (typeof id === "string") latest.current.onSelect(id);
      });
      for (const layer of ["clusters", "venue-points"]) {
        instance.on("mouseenter", layer, () => { if (!latest.current.picking) instance.getCanvas().style.cursor = "pointer"; });
        instance.on("mouseleave", layer, () => { if (!latest.current.picking) instance.getCanvas().style.cursor = ""; });
      }
      instance.on("click", (event: MapMouseEvent) => {
        if (latest.current.picking) latest.current.onPick({ lat: event.lngLat.lat, lng: event.lngLat.lng });
      });
      loaded.current = true;
      instance.fire("swell:ready");
    });

    return () => {
      loaded.current = false;
      popup.current?.remove();
      instance.remove();
      map.current = null;
    };
  }, [token]);

  // Keep the data in sync.
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const update = () => (instance.getSource("venues") as GeoJSONSource | undefined)?.setData(toGeoJson(rows));
    if (loaded.current) update();
    else instance.once("swell:ready", update);
  }, [rows]);

  // Fit to the results whenever the search or filters change.
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const fit = () => {
      if (fitKey === "default") {
        instance.easeTo({ center: defaultView.center, zoom: defaultView.zoom, duration: 700 });
        return;
      }
      const points = latest.current.rows.filter((row) => row.venue.lat !== null && row.venue.lng !== null);
      if (!points.length) return;
      if (points.length === 1) {
        instance.flyTo({ center: [points[0].venue.lng!, points[0].venue.lat!], zoom: 11 });
        return;
      }
      const bounds = new mapboxgl.LngLatBounds();
      for (const row of points) bounds.extend([row.venue.lng!, row.venue.lat!]);
      instance.fitBounds(bounds, { padding: 48, maxZoom: 11, duration: 700 });
    };
    if (loaded.current) fit();
    else instance.once("swell:ready", fit);
  }, [fitKey]);

  // Selection: highlight, popup, and bring it into view.
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const show = () => {
      instance.setFilter("venue-selected", ["==", ["get", "id"], selectedId ?? ""]);
      const previous = popup.current;
      popup.current = null; // detach first so its close handler doesn't clear the selection
      previous?.remove();
      const row = latest.current.rows.find((r) => r.venue.id === selectedId);
      if (!row || row.venue.lat === null || row.venue.lng === null) return;
      const center: [number, number] = [row.venue.lng, row.venue.lat];
      const next = new mapboxgl.Popup({ offset: 14, closeButton: true, maxWidth: "280px" })
        .setLngLat(center)
        .setDOMContent(popupNode(row, latest.current.acts))
        .addTo(instance);
      next.on("close", () => {
        if (popup.current === next) {
          popup.current = null;
          latest.current.onSelect(null);
        }
      });
      popup.current = next;
      if (flownTo.current !== `${selectedId}:${center.join(",")}`) {
        flownTo.current = `${selectedId}:${center.join(",")}`;
        instance.easeTo({ center, zoom: Math.max(instance.getZoom(), 9), duration: 600 });
      }
    };
    if (loaded.current) show();
    else instance.once("swell:ready", show);
  }, [selectedId, rows]);

  useEffect(() => {
    const instance = map.current;
    if (instance) instance.getCanvas().style.cursor = picking ? "crosshair" : "";
  }, [picking]);

  if (!token) {
    return (
      <div className="grid h-full place-items-center bg-muted/40 p-6 text-center text-sm text-muted-foreground">
        <p className="max-w-sm">
          The map needs a Mapbox token. Add <code>NEXT_PUBLIC_MAPBOX_TOKEN</code> to the environment and reload. The
          search and list work without it.
        </p>
      </div>
    );
  }
  return <div ref={container} className="h-full w-full" aria-label="Map of venues" role="region" />;
}
