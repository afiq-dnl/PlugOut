// Single source of truth for all navigable screens.
// To add a new screen: add one entry here. Sidebar and AppNavigator derive everything from this list.
export const SCREEN_REGISTRY = [
  { key: 'Map',          title: 'Map',              icon: 'map',              description: 'Find EV chargers',       isMap: true  },
  { key: 'Trip Planner', title: 'Trip Planner',     icon: 'navigation',       description: 'Plan your journey',      isMap: false },
  { key: 'Vehicle',      title: 'My Vehicle',       icon: 'battery-charging', description: 'Manage your EV',         isMap: false },
  { key: 'Analytics',    title: 'Driver Analytics', icon: 'activity',         description: 'Efficiency & savings',   isMap: false },
  { key: 'Tyre Shops',   title: 'EV Tyre Shops',   icon: 'tool',             description: 'Nearest EV specialists', isMap: false },
  { key: 'Forum',        title: 'EV Community',     icon: 'message-circle',   description: 'Tips, updates & help',   isMap: false },
  { key: 'Dashboard',    title: 'Dashboard',        icon: 'bar-chart-2',      description: 'Stats & history',        isMap: false },
] as const;

export type Screen = (typeof SCREEN_REGISTRY)[number]['key'];
