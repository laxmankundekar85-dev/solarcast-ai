import { create } from "zustand";
import { SolarPlant, UserAlert } from "../types";
import { api } from "../services/api";

interface MissionState {
  plants: SolarPlant[];
  selectedPlantId: number;
  alerts: UserAlert[];
  lowPerformanceMode: boolean;
  user: { email: string; full_name: string; role: string } | null;
  isLoadingPlants: boolean;
  setSelectedPlantId: (id: number) => void;
  setLowPerformanceMode: (v: boolean) => void;
  fetchPlants: () => Promise<void>;
  fetchAlerts: () => Promise<void>;
  ackAlert: (id: number) => Promise<void>;
  setUser: (user: any, token?: string) => void;
  logout: () => void;
}

export const useMissionStore = create<MissionState>((set, get) => ({
  plants: [],
  selectedPlantId: 1,
  alerts: [],
  lowPerformanceMode: false,
  user: null,
  isLoadingPlants: false,

  setSelectedPlantId: (id) => set({ selectedPlantId: id }),
  setLowPerformanceMode: (v) => set({ lowPerformanceMode: v }),

  fetchPlants: async () => {
    set({ isLoadingPlants: true });
    try {
      const res = await api.getPlants();
      const plants: SolarPlant[] = res.plants || [];
      set({
        plants,
        selectedPlantId: plants.some((p) => p.id === get().selectedPlantId)
          ? get().selectedPlantId
          : plants[0]?.id || 1,
      });
    } catch {
      // handled in views
    } finally {
      set({ isLoadingPlants: false });
    }
  },

  fetchAlerts: async () => {
    try {
      const res = await api.getAlerts();
      set({ alerts: res.alerts || [] });
    } catch {
      // ignore
    }
  },

  ackAlert: async (id) => {
    await api.ackAlert(id);
    set({
      alerts: get().alerts.map((a) => (a.id === id ? { ...a, is_acknowledged: true } : a)),
    });
  },

  setUser: (user, token) => {
    if (token) localStorage.setItem("solarcast_token", token);
    set({ user });
  },

  logout: () => {
    localStorage.removeItem("solarcast_token");
    set({ user: null });
  },
}));
