import { defineConfig } from 'vite'

export default defineConfig({
  resolve: {
    // src/ components resolve React from the workspace root while the demo
    // resolves its own copy; dedupe forces a single React instance.
    dedupe: ['react', 'react-dom'],
  },
})
