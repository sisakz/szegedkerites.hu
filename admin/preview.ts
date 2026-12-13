import type { Catalog } from "./catalog.ts";

// Deliberately allowlist every field. This projection can be reused by a future server-side read endpoint.
export function previewCatalog({ categories, products }: Catalog) {
  return {
    categories: categories.map(
      ({ id, parent, name, icon, image, position }) => ({
        id,
        parent,
        name,
        icon,
        image,
        position,
      }),
    ),
    products: products
      .filter((p) => p.state === "ready")
      .map(
        ({
          id,
          category,
          name,
          description,
          image,
          unit,
          documents,
          variants,
        }) => ({
          id,
          category,
          name,
          description,
          image,
          unit,
          documents: documents.map(({ name, url }) => ({ name, url })),
          variants: variants.map(({ sku, size, color, detail }) => ({
            sku,
            size,
            color,
            detail,
          })),
        }),
      ),
  };
}
export type PreviewItem = ReturnType<typeof previewCatalog>["products"][number];
