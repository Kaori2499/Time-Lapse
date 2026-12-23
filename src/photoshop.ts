import {
  batchPlayCommand,
  createCommand,
  executeAsModal,
} from "@bubblydoo/uxp-toolkit";
import { app } from "adobe:photoshop";
import { z } from "zod";

const unitValueSchema = z.union([
  z.number(),
  z.object({
    _value: z.number(),
  }),
]);

const documentInfoSchema = z
  .object({
    title: z.string().optional(),
    name: z.string().optional(),
    width: unitValueSchema.optional(),
    height: unitValueSchema.optional(),
    numberOfLayers: z.number().optional(),
  })
  .passthrough();

export interface DocumentSummary {
  name: string;
  width: number | null;
  height: number | null;
  layerCount: number | null;
}

const unitToNumber = function unitToNumber(
  value: z.infer<typeof unitValueSchema> | undefined
) {
  if (typeof value === "number") {
    return value;
  }
  if (value && typeof value._value === "number") {
    return value._value;
  }
  return null;
};

export const readActiveDocumentSummary =
  async function readActiveDocumentSummary(): Promise<DocumentSummary | null> {
    if (!app.activeDocument) {
      return null;
    }

    const info = await batchPlayCommand(
      createCommand({
        modifying: false,
        descriptor: {
          _obj: "get",
          _target: [
            { _ref: "document", _enum: "ordinal", _value: "targetEnum" },
          ],
        },
        schema: documentInfoSchema,
      })
    );

    return {
      name: info.title ?? info.name ?? app.activeDocument.name,
      width: unitToNumber(info.width),
      height: unitToNumber(info.height),
      layerCount: info.numberOfLayers ?? app.activeDocument.layers.length,
    };
  };

export const addEmptyLayer = async function addEmptyLayer() {
  if (!app.activeDocument) {
    throw new Error("Open a document first.");
  }

  await executeAsModal("Add empty layer", async (ctx) => {
    await ctx.batchPlayCommand(
      createCommand({
        modifying: true,
        descriptor: {
          _obj: "make",
          _target: [{ _ref: "layer" }],
        },
        schema: z.unknown(),
      })
    );
  });
};
