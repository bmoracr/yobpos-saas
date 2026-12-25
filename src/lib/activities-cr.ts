export interface EconomicActivityCR {
  code: string;
  label: string;
  group: string;
}

export const ECONOMIC_ACTIVITIES_CR: EconomicActivityCR[] = [
  { code: "471101", label: "Venta al por menor en pulperías y abastecedores", group: "Pulpería / Abarrotes" },
  { code: "471102", label: "Venta al por menor en minisúperes y supermercados", group: "Pulpería / Abarrotes" },
  { code: "471901", label: "Venta al por menor en bazares y tiendas de conveniencia", group: "Comercio General" },
  { code: "472101", label: "Venta al por menor de frutas, verduras y granos", group: "Abarrotes / Granel" },
  { code: "472201", label: "Venta al por menor de carnes y embutidos", group: "Carnicería" },
  { code: "472301", label: "Venta al por menor de productos de panadería y repostería", group: "Panadería" },
  { code: "472401", label: "Venta al por menor de bebidas, licores y refrescos", group: "Bebidas" },
  { code: "475101", label: "Venta al por menor de productos textiles y telas", group: "Textil" },
  { code: "475901", label: "Venta al por menor de artículos para el hogar y ferretería menor", group: "Hogar" },
  { code: "476101", label: "Venta al por menor de libros, papelería y útiles", group: "Librería" },
  { code: "476301", label: "Venta al por menor de artículos deportivos", group: "Deportes" },
  { code: "477101", label: "Venta al por menor de prendas de vestir (boutique / tienda de ropa)", group: "Ropa / Boutique" },
  { code: "477102", label: "Venta al por menor de ropa interior, medias y accesorios textiles", group: "Ropa / Boutique" },
  { code: "477103", label: "Venta al por menor de ropa deportiva y casual", group: "Ropa / Boutique" },
  { code: "477201", label: "Venta al por menor de calzado, tenis y sandalias", group: "Calzado" },
  { code: "477202", label: "Venta al por menor de artículos de cuero, bolsos y billeteras", group: "Accesorios" },
  { code: "477301", label: "Venta al por menor de productos farmacéuticos y cuidado personal", group: "Farmacia / Cuidado" },
  { code: "477302", label: "Venta al por menor de cosméticos y perfumería", group: "Belleza" },
  { code: "477401", label: "Venta al por menor de bisutería, relojes y accesorios", group: "Accesorios" },
  { code: "474101", label: "Venta al por menor de accesorios electrónicos y celulares", group: "Tecnología" },
  { code: "561001", label: "Servicios de soda, cafetería y comidas rápidas", group: "Alimentos" },
];

export function searchEconomicActivities(query: string): EconomicActivityCR[] {
  const clean = query.trim().toLowerCase();
  if (!clean) return ECONOMIC_ACTIVITIES_CR;
  return ECONOMIC_ACTIVITIES_CR.filter(
    (item) =>
      item.code.includes(clean) ||
      item.label.toLowerCase().includes(clean) ||
      item.group.toLowerCase().includes(clean)
  );
}
