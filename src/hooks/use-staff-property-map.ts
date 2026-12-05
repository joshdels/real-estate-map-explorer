"use client";

import { useEffect, useRef } from "react";
import type { ListingBounds } from "@/lib/listings";
import type { Dataset, Property } from "@/lib/types";
import { MapController } from "@/explorer/map-controller";

export function useStaffPropertyMap(
  data: Dataset,
  selected: Property | undefined,
  onSelect: (property: Property) => void,
  onViewport?: (bounds: ListingBounds) => void,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<MapController | null>(null);
  const selectRef = useRef(onSelect);
  const viewportRef = useRef(onViewport);

  useEffect(() => {
    selectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    viewportRef.current = onViewport;
  }, [onViewport]);

  useEffect(() => {
    if (!containerRef.current) return;
    const controller = new MapController(containerRef.current);
    controllerRef.current = controller;
    controller.onPropertySelect((property) => selectRef.current(property));
    controller.onViewportChange(() => viewportRef.current?.(controller.viewportBounds()));
    return () => {
      controller.destroy();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    controller.render(data);
    if (selected) controller.focus(selected);
    else controller.showAll();
  }, [data, selected]);

  return containerRef;
}
