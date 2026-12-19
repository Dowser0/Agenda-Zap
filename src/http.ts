import { Hono } from "hono";
import type { Agenda } from "./agenda.js";

export interface ConfigHttp {
  senhaDono: string;
  segredoSessao: string;
}

export function criarApp(_agenda: Agenda, _config: ConfigHttp): Hono {
  throw new Error("não implementado");
}
