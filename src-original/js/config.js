/**
 * Central Dashboard Configuration
 * Edit this file to customize dashboard sources and rotation settings
 */

export const CONFIG = {
  // Dashboard configurations
  dashboards: [
    {
      id: 'delivery',
      name: 'Delivery System',
      url: 'http://localhost:4173',
      duration: 30
    },
    {
      id: 'oee',
      name: 'OEE Monitoring',
      url: 'http://localhost:3333',
      duration: 20
    },
    {
      id: 'stock-fg',
      name: 'Stock FG',
      url: 'http://localhost:3008',
      duration: 30
    }
  ],

  // Global settings
  defaultDuration: 25, // fallback duration in seconds
  transitionDuration: 800, // fade transition in ms
  transitionType: 'fade', // 'fade', 'slide', or 'none'

  // UI Settings
  showDashboardLabel: true,
  showCountdown: true,
  showNavigationDots: true,
  showNextDashboardPreview: true, // show small preview of next dashboard

  // Controls
  enableKeyboardControls: true,
  enableTouchControls: true,
  enableFullscreenHint: true,

  // Error handling
  maxRetries: 3,
  retryDelay: 5000, // ms before retrying failed dashboard
  skipOnError: true // skip to next dashboard if one fails

};

// Helper to get dashboard by ID
export function getDashboard(id) {
  return CONFIG.dashboards.find(d => d.id === id);
}

// Helper to get next dashboard in rotation
export function getNextDashboard(currentIndex) {
  const nextIndex = (currentIndex + 1) % CONFIG.dashboards.length;
  return CONFIG.dashboards[nextIndex];
}
