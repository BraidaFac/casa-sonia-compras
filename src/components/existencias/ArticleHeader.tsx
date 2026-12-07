"use client";
import { Text, Skeleton } from "@mantine/core";
import type { ExistenciasProduct } from "@/types";
import { useConfigVigente } from "@/hooks/useConfigVigente";
import { useCategoriasFlat } from "@/hooks/useCategoriasFlat";
import { resolverTodos, BandaDescuentosPromos } from "./PreciosCalculados";
import css from "./ArticleHeader.module.css";

interface ArticleHeaderProps {
  product: ExistenciasProduct;
  selectedColorValueId: number | null;
  loading?: boolean;
}

function fmtPrecio(n: number) {
  return n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function ArticleHeader({ product, selectedColorValueId, loading }: ArticleHeaderProps) {
  const { data: configVigente } = useConfigVigente();
  const { data: categorias = [] } = useCategoriasFlat();

  const selectedVariant =
    product.variants.find((v) => v.colorAttributeValueId === selectedColorValueId) ??
    product.variants[0] ??
    null;

  const imageUrl = selectedVariant?.imageUrl ?? null;

  // Calcular precios por cada medio de pago con descuento
  const descuentosResueltos =
    product.listPrice !== null && configVigente
      ? resolverTodos(product.listPrice, product.categoryId, configVigente.descuentos, categorias)
      : [];

  const hasPromosOrDescuentos =
    product.listPrice !== null &&
    configVigente &&
    (configVigente.descuentos.length > 0 || configVigente.promos.hoy.length > 0);

  return (
    <div className={css.div1}>
      {/* ── Fila principal ── */}
      <div
        className={css.div2}
      >
        {/* Foto */}
        <div
          className={css.div3}
        >
          {loading ? (
            <Skeleton width={88} height={106} />
          ) : imageUrl ? (
            <img
              src={imageUrl}
              alt={product.name}
              className={css.img1}
            />
          ) : (
            <Text size="xs" c="dimmed" ta="center" px={4}>
              Sin foto
            </Text>
          )}
        </div>

        {/* Info: nombre + ref + atributos + precios */}
        <div className={css.div4}>
          {loading ? (
            <>
              <Skeleton height={20} width="65%" mb={6} />
              <Skeleton height={12} width="35%" mb={10} />
              <Skeleton height={14} width="80%" mb={12} />
              <div className={css.div5}>
                <Skeleton height={58} width={140} radius="md" />
                <Skeleton height={58} width={140} radius="md" />
              </div>
            </>
          ) : (
            <>
              {/* Nombre */}
              <Text
                fw={700}
                size="md"
                className={css.text1}
              >
                {product.name}
              </Text>

              {/* Referencia */}
              {product.ref && (
                <Text size="xs" c="dimmed" className={css.text2}>
                  {product.ref}
                </Text>
              )}

              {/* Atributos descriptivos */}
              {product.attributes.length > 0 && (
                <div className={css.div6}>
                  {product.attributes.map((attr) => (
                    <div
                      key={attr.label}
                      className={css.div7}
                    >
                      <span
                        className={css.span1}
                      >
                        {attr.label}
                      </span>
                      <span className={css.span2}>
                        {attr.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* ── Precios ── */}
              {product.listPrice !== null && (
                <div className={css.div8}>
                  {/* TARJETA — siempre visible */}
                  <div
                    className={css.div9}
                  >
                    <Text c="dimmed" fw={600} className={css.text3}>
                      Precio tarjeta
                    </Text>
                    <Text fw={700} size="md" c="var(--mantine-color-blue-4)" className={css.text4}>
                      ${fmtPrecio(product.listPrice)}
                    </Text>
                  </div>

                  {/* Un box por cada medio de pago con descuento vigente */}
                  {descuentosResueltos.map((d) => (
                    <div
                      key={d.medioPagoId}
                      className={css.div10}
                    >
                      <Text c="dimmed" fw={600} className={css.text3}>
                        {d.nombre}
                      </Text>
                      <Text fw={700} size="md" c="var(--mantine-color-green-4)" className={css.text4}>
                        ${fmtPrecio(d.precio)}
                      </Text>
                      <Text size="10px" c="var(--mantine-color-green-5)" fw={600} className={css.text5}>
                        {d.label}
                      </Text>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ── Banda de descuentos y promos ── */}
      {!loading && hasPromosOrDescuentos && (
        <BandaDescuentosPromos
          listPrice={product.listPrice!}
          categoryId={product.categoryId}
          descuentos={configVigente!.descuentos}
          promosHoy={configVigente!.promos.hoy}
          categorias={categorias}
        />
      )}
    </div>
  );
}
