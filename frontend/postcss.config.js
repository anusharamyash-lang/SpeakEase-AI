import path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'

const __dirname = fileURLToPath(new URL('.', import.meta.url))

// Use file:// URLs so Windows absolute paths work with dynamic import().
// This pins both plugins to the local node_modules, preventing PostCSS from
// walking up to a globally installed Tailwind v3 that conflicts with v4.
const { default: tailwindcss } = await import(
  pathToFileURL(path.resolve(__dirname, 'node_modules/@tailwindcss/postcss/dist/index.mjs')).href
)
const autoprefixerMod = await import(
  pathToFileURL(path.resolve(__dirname, 'node_modules/autoprefixer/lib/autoprefixer.js')).href
)
const autoprefixer = autoprefixerMod.default ?? autoprefixerMod

export default { plugins: [tailwindcss, autoprefixer] }
