import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) {
              return 'vendor-react';
            }
            if (id.includes('/firebase/') || id.includes('/@firebase/')) {
              return 'vendor-firebase';
            }
            if (id.includes('/xlsx/')) {
              return 'vendor-xlsx';
            }
            if (id.includes('/react-icons/')) {
              return 'vendor-icons';
            }
          }
          if (id.includes('/src/data/monsters.json')) {
            return 'data-monsters';
          }
          if (
            id.includes('/src/data/open5e_magicitems.json')
            || id.includes('/src/data/open5e_weapons.json')
            || id.includes('/src/data/srd_magicitems_es.json')
            || id.includes('/src/data/srd_equipment_es.json')
          ) {
            return 'data-magicitems';
          }
          if (id.includes('/src/data/spells.json')) {
            return 'data-spells';
          }
        },
      },
    },
  },
});
