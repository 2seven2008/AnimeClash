import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
export default {
  output: "standalone",
  reactStrictMode: true,
  // só desenvolvimento: permite abrir um 2º jogador em http://127.0.0.1:3000 (outro localStorage)
  allowedDevOrigins: ["127.0.0.1"],
  // raiz do monorepo (caminho válido em Windows, Mac e Linux)
  outputFileTracingRoot: path.resolve(here, "../../"),
};
