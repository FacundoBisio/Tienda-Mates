export type ReviewStatus = 'pending' | 'approved' | 'hidden';

export interface Review {
  id?: string;           // asignado por el admin la primera vez que lista reseñas
  status?: ReviewStatus; // sin status = aprobada (reseñas viejas)
  author: string;
  rating: number;        // 1-5
  text: string;
  date: string;          // ISO yyyy-mm-dd
}

export interface Product {
  id: string;
  name: string;
  compareAtPrice?: number; // oferta: precio anterior (se muestra tachado si es mayor que price)
  saleLabel?: string;    // oferta: motivo ("Liquidación", "Hot Sale"…)
  saleEndsAt?: string;   // oferta: fin (ISO, 23:59 hora argentina); vencida, normalize vuelve al precio anterior
  price: number;         // en Mongo puede quedar string hasta correr scripts/migrate-price.mjs; productsDb normaliza al leer
  image: string;
  gallery?: string[];    // fotos extra (la portada es image)
  imageSource?: string;  // portada sin procesar (sin fondo cambiado ni logo): para regenerarla con otras opciones
  href: string;
  description?: string;
  stock: number;
  category?: string;
  catKey?: string;
  reviews?: Review[];
  hidden?: boolean;      // true = no se muestra en la tienda
  featured?: boolean;    // true = aparece en "Destacados" de la home
  featuredRank?: number; // orden dentro de Destacados (0 = primero)
}

export type OrderStatus = 'pendiente' | 'confirmado' | 'entregado' | 'cancelado';

export interface OrderItem {
  productId: string;
  name: string;
  price: number;         // precio unitario: el de la DB en pedidos web; en pedidos del admin puede ser un precio especial
  quantity: number;
  image?: string;
}

export interface OrderCustomer {
  name?: string;
  phone?: string;
  city?: string;                    // localidad (la carga el cliente en el carrito)
  delivery?: 'envio' | 'retiro';
}

export interface Order {
  id: string;            // generado en el cliente (FF-XXXXXX) para poder mandarlo en el mensaje de WhatsApp
  items: OrderItem[];
  total: number;
  status: OrderStatus;
  stockApplied: boolean; // true mientras el pedido tiene stock descontado (confirmado/entregado)
  createdAt: string;     // ISO
  updatedAt: string;     // ISO
  note?: string;
  customer?: OrderCustomer;
  source?: 'web' | 'admin'; // sin source = web (pedidos viejos)
}

export interface StoreSettings {
  lowStockThreshold: number;
  discountStock: boolean; // default de "Descontar stock" al confirmar/entregar pedidos
}

export interface CartItem extends Product {
  quantity: number;
}

export interface MatesSubcategories {
  [subcat: string]: Product[];
}

export interface ProductsData {
  MATES: MatesSubcategories;
  TERMOS: Product[];
  YERBAS: Product[];
  BOMBILLAS: Product[];
  ACCESORIOS: Product[];
  COMBOS: Product[];
}

export interface CartContextValue {
  cartItems: CartItem[];
  addToCart: (product: Product) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
  updateQuantity: (id: string, newQuantity: number) => void;
  allProducts: ProductsData | Record<string, never>;
  isLoading: boolean;
  getAvailableStock: (id: string) => number;
}

export interface ProductMeta {
  product: Product | null;
  categorySlug: string | null;
  categoryLabel: string | null;
  subCategory?: string;
}
