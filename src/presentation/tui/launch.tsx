import React from "react";
import { render } from "ink";
import type { KnowledgeGraph } from "../../domain/entities/index.js";
import { NeuralGraphApp } from "./App.js";

export async function launchTui(graph: KnowledgeGraph): Promise<void> {
  const instance = render(<NeuralGraphApp graph={graph} />);
  await instance.waitUntilExit();
}
