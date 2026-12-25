export interface StarterCategorySeed {
  name: string;
  color: string;
}

export interface StarterVariantSeed {
  size: string;
  color: string;
  sku: string;
  barcode: string;
  stock: number;
  minStock: number;
}

export interface StarterProductSeed {
  categoryName: string;
  name: string;
  description: string;
  sku: string;
  barcode: string;
  cabysCode: string;
  ivaRate: number;
  ivaTariffCode: string;
  unitOfMeasure: "Unid" | "kg" | "g" | "L";
  allowDecimalQty: boolean;
  hasVariants: boolean;
  price: number;
  cost: number;
  stock: number;
  minStock: number;
  variants?: StarterVariantSeed[];
}

export function getStarterCategories(businessType: string): StarterCategorySeed[] {
  if (businessType === "ROPA") {
    return [
      { name: "Camisetas", color: "#2563eb" },
      { name: "Pantalones", color: "#0f766e" },
      { name: "Vestidos", color: "#db2777" },
      { name: "Calzado", color: "#ea580c" },
      { name: "Accesorios", color: "#7c3aed" },
    ];
  }
  if (businessType === "GENERAL") {
    return [
      { name: "General", color: "#059669" },
      { name: "Canasta Básica", color: "#16a34a" },
      { name: "Granel", color: "#d97706" },
    ];
  }
  return [
    { name: "Abarrotes", color: "#059669" },
    { name: "Lácteos y Fríos", color: "#0284c7" },
    { name: "Bebidas y Snacks", color: "#d97706" },
    { name: "Granel y Verduras", color: "#16a34a" },
    { name: "Limpieza", color: "#7c3aed" },
  ];
}

export function getStarterProducts(businessType: string): StarterProductSeed[] {
  if (businessType === "ROPA") {
    return [
      {
        categoryName: "Camisetas",
        name: "Camiseta Algodón Clásica",
        description: "Producto inicial editable con tallas y colores",
        sku: "INI-CAM-01",
        barcode: "7443001000010",
        cabysCode: "2822501000100",
        ivaRate: 13,
        ivaTariffCode: "08",
        unitOfMeasure: "Unid",
        allowDecimalQty: false,
        hasVariants: true,
        price: 12000,
        cost: 6500,
        stock: 15,
        minStock: 3,
        variants: [
          { size: "S", color: "Blanco", sku: "INI-CAM-S-BLA", barcode: "7443001000101", stock: 5, minStock: 2 },
          { size: "M", color: "Blanco", sku: "INI-CAM-M-BLA", barcode: "7443001000102", stock: 5, minStock: 2 },
          { size: "L", color: "Negro", sku: "INI-CAM-L-NEG", barcode: "7443001000103", stock: 5, minStock: 2 },
        ],
      },
      {
        categoryName: "Pantalones",
        name: "Pantalón Jeans Slim",
        description: "Mezclilla stretch editable",
        sku: "INI-JEA-01",
        barcode: "7443002000010",
        cabysCode: "2822101000100",
        ivaRate: 13,
        ivaTariffCode: "08",
        unitOfMeasure: "Unid",
        allowDecimalQty: false,
        hasVariants: true,
        price: 24500,
        cost: 14000,
        stock: 8,
        minStock: 2,
        variants: [
          { size: "30", color: "Azul", sku: "INI-JEA-30-AZU", barcode: "7443002000101", stock: 4, minStock: 2 },
          { size: "32", color: "Azul", sku: "INI-JEA-32-AZU", barcode: "7443002000102", stock: 4, minStock: 2 },
        ],
      },
      {
        categoryName: "Accesorios",
        name: "Gorra Casual",
        description: "Talla única ajustable",
        sku: "INI-GOR-01",
        barcode: "7443003000010",
        cabysCode: "2824101000100",
        ivaRate: 13,
        ivaTariffCode: "08",
        unitOfMeasure: "Unid",
        allowDecimalQty: false,
        hasVariants: false,
        price: 8500,
        cost: 4000,
        stock: 10,
        minStock: 3,
      },
    ];
  }

  if (businessType === "GENERAL") {
    return [
      {
        categoryName: "General",
        name: "Artículo Estándar IVA 13%",
        description: "Producto de ejemplo listo para editar",
        sku: "INI-GEN-01",
        barcode: "7444001000010",
        cabysCode: "6222100000000",
        ivaRate: 13,
        ivaTariffCode: "08",
        unitOfMeasure: "Unid",
        allowDecimalQty: false,
        hasVariants: false,
        price: 5000,
        cost: 3200,
        stock: 20,
        minStock: 5,
      },
      {
        categoryName: "Canasta Básica",
        name: "Artículo Canasta Básica 1%",
        description: "Ejemplo con tarifa reducida del 1%",
        sku: "INI-CAN-01",
        barcode: "7444001000027",
        cabysCode: "2316102000100",
        ivaRate: 1,
        ivaTariffCode: "02",
        unitOfMeasure: "Unid",
        allowDecimalQty: false,
        hasVariants: false,
        price: 1500,
        cost: 1100,
        stock: 25,
        minStock: 5,
      },
      {
        categoryName: "Granel",
        name: "Artículo por Peso",
        description: "Venta fraccionada en kilogramos",
        sku: "INI-GRA-01",
        barcode: "2000101",
        cabysCode: "2225101010100",
        ivaRate: 1,
        ivaTariffCode: "02",
        unitOfMeasure: "kg",
        allowDecimalQty: true,
        hasVariants: false,
        price: 3000,
        cost: 2100,
        stock: 15,
        minStock: 3,
      },
    ];
  }

  return [
    {
      categoryName: "Abarrotes",
      name: "Arroz Blanco 1.8kg",
      description: "Producto inicial editable",
      sku: "INI-ARR-18",
      barcode: "7445001000011",
      cabysCode: "2316102000100",
      ivaRate: 1,
      ivaTariffCode: "02",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      hasVariants: false,
      price: 2100,
      cost: 1700,
      stock: 24,
      minStock: 6,
    },
    {
      categoryName: "Lácteos y Fríos",
      name: "Leche 1L",
      description: "Caja UHT canasta básica",
      sku: "INI-LEC-1L",
      barcode: "7445001000028",
      cabysCode: "2211001010100",
      ivaRate: 1,
      ivaTariffCode: "02",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      hasVariants: false,
      price: 1050,
      cost: 850,
      stock: 24,
      minStock: 6,
    },
    {
      categoryName: "Abarrotes",
      name: "Café Molido 500g",
      description: "Tueste clásico",
      sku: "INI-CAF-500",
      barcode: "7445001000035",
      cabysCode: "2391101010100",
      ivaRate: 1,
      ivaTariffCode: "02",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      hasVariants: false,
      price: 3200,
      cost: 2600,
      stock: 15,
      minStock: 4,
    },
    {
      categoryName: "Granel y Verduras",
      name: "Queso Fresco a Granel",
      description: "Venta por peso en kilogramos",
      sku: "INI-QUE-KG",
      barcode: "2000201",
      cabysCode: "2225101010100",
      ivaRate: 1,
      ivaTariffCode: "02",
      unitOfMeasure: "kg",
      allowDecimalQty: true,
      hasVariants: false,
      price: 4600,
      cost: 3600,
      stock: 10,
      minStock: 2,
    },
    {
      categoryName: "Bebidas y Snacks",
      name: "Refresco Gaseoso 600ml",
      description: "Bebida fría IVA 13%",
      sku: "INI-REF-600",
      barcode: "7445001000042",
      cabysCode: "2449001010100",
      ivaRate: 13,
      ivaTariffCode: "08",
      unitOfMeasure: "Unid",
      allowDecimalQty: false,
      hasVariants: false,
      price: 950,
      cost: 680,
      stock: 36,
      minStock: 10,
    },
  ];
}
