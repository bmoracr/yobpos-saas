export interface CabysEntry {
  code: string;
  description: string;
  ivaRate: 0 | 1 | 2 | 4 | 8 | 13;
  tariffCode: "01" | "02" | "03" | "04" | "07" | "08";
  categoryHint: string;
}

export const CABYS_CATALOG_CR: CabysEntry[] = [
  // Abarrotes y Canasta Básica (1%)
  { code: "2316102000100", description: "Arroz blanco o precocido en grano (Canasta Básica)", ivaRate: 1, tariffCode: "02", categoryHint: "Abarrotes" },
  { code: "0170101000100", description: "Frijoles negros o rojos secos en bolsa", ivaRate: 1, tariffCode: "02", categoryHint: "Abarrotes" },
  { code: "2211001010100", description: "Leche líquida de vaca entera o semidescremada", ivaRate: 1, tariffCode: "02", categoryHint: "Lácteos" },
  { code: "2391101010100", description: "Café molido o en grano tostado", ivaRate: 1, tariffCode: "02", categoryHint: "Abarrotes" },
  { code: "2341001000100", description: "Pan cuadrado blanco o integral", ivaRate: 1, tariffCode: "02", categoryHint: "Panadería" },
  { code: "0231000000100", description: "Huevos frescos de gallina", ivaRate: 1, tariffCode: "02", categoryHint: "Abarrotes" },
  { code: "2225101010100", description: "Queso fresco tierno tipo Turrialba", ivaRate: 1, tariffCode: "02", categoryHint: "Lácteos / Granel" },
  { code: "0151000000100", description: "Papa fresca para consumo", ivaRate: 1, tariffCode: "02", categoryHint: "Verduras / Granel" },
  { code: "0123400000100", description: "Tomate fresco", ivaRate: 1, tariffCode: "02", categoryHint: "Verduras / Granel" },
  { code: "0125301000100", description: "Cebolla seca blanca o morada", ivaRate: 1, tariffCode: "02", categoryHint: "Verduras / Granel" },
  { code: "0131200000100", description: "Banano y plátano fresco", ivaRate: 1, tariffCode: "02", categoryHint: "Frutas / Granel" },
  { code: "2351101000100", description: "Azúcar blanco o moreno de caña", ivaRate: 1, tariffCode: "02", categoryHint: "Abarrotes" },
  { code: "2153101000100", description: "Aceite vegetal comestible (soya, girasol, palma)", ivaRate: 1, tariffCode: "02", categoryHint: "Abarrotes" },
  { code: "2371000000100", description: "Pastas alimenticias secas (espagueti, caracoles)", ivaRate: 1, tariffCode: "02", categoryHint: "Abarrotes" },
  { code: "2311001000100", description: "Harina de maíz nixtamalizada para tortillas", ivaRate: 1, tariffCode: "02", categoryHint: "Abarrotes" },
  { code: "2124201000100", description: "Atún enlatado en agua o aceite", ivaRate: 1, tariffCode: "02", categoryHint: "Abarrotes" },
  { code: "2111101000100", description: "Carne de res fresca o molida", ivaRate: 1, tariffCode: "02", categoryHint: "Carnes / Granel" },
  { code: "2112101000100", description: "Pechuga o muslo de pollo fresco", ivaRate: 1, tariffCode: "02", categoryHint: "Carnes / Granel" },

  // Bebidas, Snacks y Confitería (13%)
  { code: "2449001010100", description: "Bebidas gaseosas y refrescos azucarados", ivaRate: 13, tariffCode: "08", categoryHint: "Bebidas" },
  { code: "2441001000100", description: "Agua embotellada purificada", ivaRate: 13, tariffCode: "08", categoryHint: "Bebidas" },
  { code: "2342001000100", description: "Galletas dulces, saladas y repostería empacada", ivaRate: 13, tariffCode: "08", categoryHint: "Snacks" },
  { code: "2367001000100", description: "Chocolates, confites y golosinas", ivaRate: 13, tariffCode: "08", categoryHint: "Snacks" },
  { code: "2399901000100", description: "Snacks salados, papas tostadas y tortrix", ivaRate: 13, tariffCode: "08", categoryHint: "Snacks" },
  { code: "2431001000100", description: "Cerveza nacional o importada", ivaRate: 13, tariffCode: "08", categoryHint: "Bebidas" },
  { code: "1800000000100", description: "Hielo en bolsa para consumo", ivaRate: 13, tariffCode: "08", categoryHint: "Fríos" },

  // Limpieza y Cuidado Personal (13% / 1% papel higiénico según CB)
  { code: "3532201000100", description: "Detergente líquido o en polvo y jabón lavaplatos", ivaRate: 13, tariffCode: "08", categoryHint: "Limpieza" },
  { code: "3532301000100", description: "Desinfectante, cloro y limpiador de pisos", ivaRate: 13, tariffCode: "08", categoryHint: "Limpieza" },
  { code: "3219301000100", description: "Papel higiénico (Canasta Básica)", ivaRate: 1, tariffCode: "02", categoryHint: "Limpieza / Hogar" },
  { code: "3532101000100", description: "Jabón de tocador y champú personal", ivaRate: 13, tariffCode: "08", categoryHint: "Cuidado Personal" },
  { code: "3531001000100", description: "Pasta dental y cepillos dentales", ivaRate: 1, tariffCode: "02", categoryHint: "Cuidado Personal" },

  // Ropa, Calzado y Accesorios (13%)
  { code: "2822501000100", description: "Camisetas (T-shirts) y blusas de algodón o sintéticas", ivaRate: 13, tariffCode: "08", categoryHint: "Ropa" },
  { code: "2822101000100", description: "Pantalones, jeans y shorts para hombre", ivaRate: 13, tariffCode: "08", categoryHint: "Ropa" },
  { code: "2822301000100", description: "Pantalones, jeans y shorts para mujer", ivaRate: 13, tariffCode: "08", categoryHint: "Ropa" },
  { code: "2822401000100", description: "Vestidos y faldas para dama o niña", ivaRate: 13, tariffCode: "08", categoryHint: "Ropa" },
  { code: "2823601000100", description: "Suéteres, abrigos, sudaderas y chaquetas", ivaRate: 13, tariffCode: "08", categoryHint: "Ropa" },
  { code: "2822901000100", description: "Ropa interior, medias y pijamas", ivaRate: 13, tariffCode: "08", categoryHint: "Ropa" },
  { code: "2931001000100", description: "Calzado casual, tenis y zapatillas deportivas", ivaRate: 13, tariffCode: "08", categoryHint: "Calzado" },
  { code: "2933001000100", description: "Sandalias y calzado abierto", ivaRate: 13, tariffCode: "08", categoryHint: "Calzado" },
  { code: "2824101000100", description: "Gorras, sombreros y accesorios textiles", ivaRate: 13, tariffCode: "08", categoryHint: "Accesorios" },
  { code: "2922001000100", description: "Bolsos, carteras, mochilas y billeteras", ivaRate: 13, tariffCode: "08", categoryHint: "Accesorios" },
  { code: "2912001000100", description: "Cinturones y fajas de cuero o sintéticos", ivaRate: 13, tariffCode: "08", categoryHint: "Accesorios" },

  // Genéricos / Servicios
  { code: "6222100000000", description: "Venta al por menor de alimentos, bebidas y abarrotes", ivaRate: 13, tariffCode: "08", categoryHint: "General" },
  { code: "6225100000000", description: "Venta al por menor de prendas de vestir y calzado", ivaRate: 13, tariffCode: "08", categoryHint: "General" },
  { code: "3526000000100", description: "Medicamentos de venta libre (Tarifa reducida 2%)", ivaRate: 2, tariffCode: "03", categoryHint: "Farmacia / Pulpería" },
];

export function searchCabys(query: string): CabysEntry[] {
  const clean = query.trim().toLowerCase();
  if (!clean) return CABYS_CATALOG_CR;
  return CABYS_CATALOG_CR.filter(
    (item) =>
      item.code.includes(clean) ||
      item.description.toLowerCase().includes(clean) ||
      item.categoryHint.toLowerCase().includes(clean)
  );
}
