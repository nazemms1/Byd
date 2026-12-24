"use client";

import { updateCar } from "./cars";
import type { Garage } from "./garage";
import { changeCars, useActiveCar } from "./use-cars";

/** بيانات صيانة السيارة المختارة. */
export const useGarage = () => useActiveCar().garage;

export const updateGarage = (change: (garage: Garage) => Garage) =>
  changeCars((store) => updateCar(store, store.active, (car) => ({ ...car, garage: change(car.garage) }), Date.now()));
