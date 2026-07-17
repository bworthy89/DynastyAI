/// <reference types="vite/client" />
// Brings in Vite's ambient module declarations for the renderer: CSS side-effect
// imports (`import "./styles/base.css"`), static assets (woff2, images), and
// import.meta.env. Without this, tsc rejects the style imports in main.tsx.
