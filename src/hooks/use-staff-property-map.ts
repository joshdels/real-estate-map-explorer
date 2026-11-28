"use client";

import { useEffect, useRef } from "react";
import type { Dataset, Property } from "@/lib/types";
import { MapController } from "@/explorer/map-controller";

export function useStaffPropertyMap(
  data: Dataset,
  selected: Property | undefined,
  onSelect: (property: Property) => void,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<MapController | null>(null);
  const selectRef = useRef(onSelect);

  useEffect(() => {
    selectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!containerRef.current) return;
    const controller = new MapController(containerRef.current);
    controllerRef.current = controller;
    controller.onPropertySelect((property) => selectRef.current(property));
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
