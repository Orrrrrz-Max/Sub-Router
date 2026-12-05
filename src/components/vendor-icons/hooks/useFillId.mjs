import { useId, useMemo } from "react";

// Vendored from @lobehub/icons/es/hooks/useFillId.mjs (MIT), with es-toolkit's
// kebabCase inlined so the icons carry no dependency beyond React. The id only
// has to be unique per document, so a local implementation is enough.
const kebabCase = (input) =>
  String(input ?? "")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[\s_.]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();

const useFillId = (namespace) => {
  const uniqueId = useId();
  const id = `lobe-icons-${kebabCase(namespace)}-${uniqueId}`;
  return useMemo(
    () => ({
      fill: `url(#${id})`,
      id,
    }),
    [namespace],
  );
};

const useFillIds = (namespace, length) => {
  const uniqueId = useId();
  return useMemo(() => {
    return Array.from({ length }, (_, i) => {
      const id = `lobe-icons-${kebabCase(namespace)}-${i}-${uniqueId}`;
      return {
        fill: `url(#${id})`,
        id,
      };
    });
  }, [namespace, length, uniqueId]);
};

export { useFillId, useFillIds };
