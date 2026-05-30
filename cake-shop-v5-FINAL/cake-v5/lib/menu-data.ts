// lib/menu-data.ts
// Complete bakery menu — all categories, items, prices, badges.
// Import this wherever the menu needs to be rendered or referenced.

export interface MenuItem {
  name: string
  emoji: string
  desc: string
  badges: string[]
  p500?: number
  p1k?: number
  from?: number
  unitPrice?: number
  unit?: string
}

export interface MenuSection {
  id: string
  label: string
  icon: string
  iconBg: string
  iconColor: string
  items: MenuItem[]
}

export const MENU_SECTIONS: MenuSection[] = [
  {
    id: "cream", label: "Cream Cakes", icon: "cake", iconBg: "#E8F5E9", iconColor: "#2E7D32",
    items: [
      { name: "Chocolate Truffle",      emoji: "🍫", desc: "Rich dark chocolate layers with truffle ganache",          badges: ["bestseller"],           p500: 750,  p1k: 1350 },
      { name: "Vanilla Dream",           emoji: "🤍", desc: "Classic soft vanilla sponge with fresh cream",             badges: [],                       p500: 650,  p1k: 1150 },
      { name: "Red Velvet",              emoji: "❤️", desc: "Velvety red sponge with cream cheese frosting",            badges: ["bestseller", "hot"],     p500: 850,  p1k: 1550 },
      { name: "Butterscotch Delight",    emoji: "🍬", desc: "Caramel-butterscotch layers with crunchy bits",            badges: [],                       p500: 700,  p1k: 1250 },
      { name: "Black Forest",            emoji: "🍒", desc: "German chocolate with cherries and whipped cream",         badges: [],                       p500: 780,  p1k: 1400 },
      { name: "Strawberry Fresh Cream",  emoji: "🍓", desc: "Light sponge loaded with fresh strawberries",              badges: ["new"],                  p500: 720,  p1k: 1300 },
      { name: "Blueberry Cream",         emoji: "🫐", desc: "Blueberry compote with vanilla cream layers",              badges: ["new"],                  p500: 780,  p1k: 1420 },
      { name: "Mango Delight",           emoji: "🥭", desc: "Alphonso mango pulp with fresh cream",                    badges: ["seasonal"],              p500: 760,  p1k: 1380 },
      { name: "Pineapple Crush",         emoji: "🍍", desc: "Classic pineapple with light cream frosting",             badges: [],                       p500: 680,  p1k: 1200 },
      { name: "Oreo Cream",              emoji: "🖤", desc: "Crushed oreo layers with dark chocolate cream",            badges: ["popular"],               p500: 820,  p1k: 1500 },
    ]
  },
  {
    id: "designer", label: "Designer Cakes", icon: "palette", iconBg: "#EDE7F6", iconColor: "#4527A0",
    items: [
      { name: "Photo Print Cake",        emoji: "📸", desc: "Edible photo printed on your cake — any design",          badges: ["popular"],               from: 1800 },
      { name: "Fondant Theme Cake",      emoji: "🎭", desc: "Fully sculpted fondant — any theme you want",             badges: [],                       from: 2200 },
      { name: "Number / Letter Cake",    emoji: "🔢", desc: "Shaped number or letter cake for milestones",             badges: ["trending"],              from: 2500 },
      { name: "Pull-Me-Up Cake",         emoji: "🎊", desc: "Surprise chocolate pull-up reveal experience",            badges: ["trending", "hot"],       from: 2800 },
      { name: "Pinata Cake",             emoji: "🎯", desc: "Smash and reveal candies hidden inside",                  badges: ["hot"],                  from: 3000 },
      { name: "Bomb / Explosive Cake",   emoji: "💥", desc: "Chocolate bomb melted with hot caramel sauce",            badges: ["hot"],                  from: 3200 },
      { name: "Naked / Semi-Naked Cake", emoji: "🌿", desc: "Rustic exposed sponge with minimal frosting",             badges: ["new"],                  from: 2000 },
      { name: "Geode Crystal Cake",      emoji: "💎", desc: "Rock candy geode embedded in fondant",                   badges: ["new"],                  from: 3500 },
      { name: "Mirror Glaze Cake",       emoji: "🪞", desc: "Ultra-shiny glaze finish in any color",                  badges: [],                       from: 2800 },
      { name: "Drip Cake",               emoji: "🍫", desc: "Chocolate drip over buttercream with toppings",           badges: [],                       from: 1900 },
    ]
  },
  {
    id: "eggless", label: "Eggless Specials", icon: "leaf", iconBg: "#E8F5E9", iconColor: "#1B5E20",
    items: [
      { name: "Eggless Chocolate Truffle", emoji: "🍫", desc: "100% eggless rich chocolate delight",                  badges: ["eggless"],               p500: 800,  p1k: 1450 },
      { name: "Eggless Red Velvet",        emoji: "❤️", desc: "Same velvety taste, completely eggless",               badges: ["eggless", "popular"],    p500: 900,  p1k: 1650 },
      { name: "Plum Cake",                 emoji: "🍇", desc: "Classic Christmas-style plum cake",                    badges: ["eggless"],               p500: 480,  p1k: 920  },
      { name: "Dates & Walnut",            emoji: "🌰", desc: "Dense and nutritious dates-walnut loaf",               badges: ["eggless", "healthy"],    p500: 550,  p1k: 1050 },
      { name: "Eggless Vanilla Sponge",    emoji: "🤍", desc: "Light airy sponge, fully eggless",                     badges: ["eggless"],               p500: 620,  p1k: 1100 },
      { name: "Eggless Black Forest",      emoji: "🍒", desc: "Cherries and cream, zero eggs",                        badges: ["eggless"],               p500: 780,  p1k: 1400 },
    ]
  },
  {
    id: "mousse", label: "Mousse & Cheesecakes", icon: "ice-cream", iconBg: "#FFF3E0", iconColor: "#E65100",
    items: [
      { name: "Classic NY Cheesecake",     emoji: "🧀", desc: "Dense baked New York style with graham base",          badges: ["bestseller"],            p500: 950,  p1k: 1750 },
      { name: "Blueberry Cheesecake",      emoji: "🫐", desc: "No-bake cheesecake with blueberry topping",            badges: ["popular"],               p500: 980,  p1k: 1800 },
      { name: "Mango Mousse Cake",         emoji: "🥭", desc: "Light airy mango mousse on sponge base",              badges: ["seasonal"],              p500: 880,  p1k: 1600 },
      { name: "Chocolate Mousse Cake",     emoji: "🍫", desc: "Silky dark chocolate mousse layers",                  badges: [],                       p500: 920,  p1k: 1700 },
      { name: "Strawberry Mousse",         emoji: "🍓", desc: "Fresh strawberry mousse — light and creamy",           badges: ["new"],                  p500: 860,  p1k: 1550 },
      { name: "Lotus Biscoff Cheesecake",  emoji: "🍪", desc: "Biscoff cookie base with caramelised cream",           badges: ["hot", "trending"],       p500: 1050, p1k: 1950 },
    ]
  },
  {
    id: "pastry", label: "Pastries & Tarts", icon: "tools-kitchen-2", iconBg: "#FFF8E1", iconColor: "#F57F17",
    items: [
      { name: "Butter Croissant",   emoji: "🥐", desc: "Flaky laminated dough — freshly baked daily",                badges: [],           unit: "per pc",    unitPrice: 60  },
      { name: "Almond Croissant",   emoji: "🥐", desc: "Filled with almond frangipane, topped with flakes",          badges: ["popular"],  unit: "per pc",    unitPrice: 80  },
      { name: "Fruit Tart",         emoji: "🍓", desc: "Custard cream tart loaded with fresh seasonal fruits",       badges: [],           unit: "per pc",    unitPrice: 120 },
      { name: "Chocolate Eclair",   emoji: "🍫", desc: "Choux pastry filled with chocolate cream",                   badges: [],           unit: "per pc",    unitPrice: 70  },
      { name: "Lemon Tart",         emoji: "🍋", desc: "Tangy lemon curd in buttery tart shell",                     badges: ["new"],      unit: "per pc",    unitPrice: 100 },
      { name: "Apple Strudel",      emoji: "🍎", desc: "Spiced apple filling in crispy filo pastry",                 badges: [],           unit: "per pc",    unitPrice: 90  },
      { name: "Choux Puff",         emoji: "⚪", desc: "Cream-filled choux pastry with caramel glaze",               badges: ["popular"],  unit: "per pc",    unitPrice: 65  },
      { name: "Danish Pastry",      emoji: "🌀", desc: "Layered pastry with jam or custard filling",                 badges: [],           unit: "per pc",    unitPrice: 70  },
    ]
  },
  {
    id: "bread", label: "Breads & Buns", icon: "bread", iconBg: "#FBE9E7", iconColor: "#BF360C",
    items: [
      { name: "Sourdough Loaf",       emoji: "🍞", desc: "Long-fermented crispy crust sourdough",                    badges: ["popular"],              unit: "per loaf",   unitPrice: 220 },
      { name: "Multigrain Bread",     emoji: "🌾", desc: "Whole wheat with seeds — healthy and hearty",              badges: ["healthy"],              unit: "per loaf",   unitPrice: 180 },
      { name: "Garlic Herb Focaccia", emoji: "🧄", desc: "Italian flatbread with garlic, rosemary and olive oil",    badges: ["new"],                  unit: "per piece",  unitPrice: 160 },
      { name: "Brioche Bun",          emoji: "🫓", desc: "Buttery soft enriched dough buns",                         badges: [],                       unit: "6 pcs",      unitPrice: 180 },
      { name: "Dinner Roll",          emoji: "🥖", desc: "Soft fluffy dinner rolls — perfect with butter",           badges: [],                       unit: "6 pcs",      unitPrice: 120 },
      { name: "Cinnamon Roll",        emoji: "🌀", desc: "Classic swirled roll with cinnamon and cream cheese glaze",badges: ["bestseller", "hot"],    unit: "per pc",     unitPrice: 90  },
      { name: "Banana Bread",         emoji: "🍌", desc: "Moist banana loaf with walnuts",                           badges: ["popular"],              unit: "per loaf",   unitPrice: 200 },
      { name: "Cheese Garlic Bread",  emoji: "🧀", desc: "Pull-apart bread loaded with cheese and garlic butter",    badges: ["hot"],                  unit: "per piece",  unitPrice: 150 },
    ]
  },
  {
    id: "cookies", label: "Cookies & Biscuits", icon: "cookie", iconBg: "#FFF3E0", iconColor: "#BF360C",
    items: [
      { name: "Classic Choco Chip Cookies", emoji: "🍪", desc: "Brown butter cookies with dark choco chips",         badges: ["bestseller"],           unit: "6 pcs",  unitPrice: 120 },
      { name: "Oreo Stuffed Cookie",        emoji: "🖤", desc: "Giant cookie stuffed with whole Oreo inside",         badges: ["trending", "hot"],      unit: "per pc", unitPrice: 80  },
      { name: "Peanut Butter Cookie",       emoji: "🥜", desc: "Thick and chewy peanut butter cookies",              badges: [],                       unit: "6 pcs",  unitPrice: 130 },
      { name: "Biscotti",                   emoji: "☕", desc: "Italian twice-baked almond biscotti",                badges: [],                       unit: "4 pcs",  unitPrice: 100 },
      { name: "Shortbread",                 emoji: "⬜", desc: "Buttery melt-in-mouth classic shortbread",            badges: [],                       unit: "6 pcs",  unitPrice: 110 },
      { name: "Red Velvet Cookie",          emoji: "❤️", desc: "Soft red velvet cookie with white choco chips",       badges: ["new"],                  unit: "6 pcs",  unitPrice: 140 },
      { name: "Nankhatai",                  emoji: "🫶", desc: "Traditional Indian cardamom shortbread biscuit",      badges: ["popular"],              unit: "8 pcs",  unitPrice: 100 },
    ]
  },
  {
    id: "muffin", label: "Muffins & Cupcakes", icon: "ice-cream-2", iconBg: "#FCE4EC", iconColor: "#880E4F",
    items: [
      { name: "Blueberry Muffin",      emoji: "🫐", desc: "Bursting with fresh blueberries and streusel top",        badges: ["bestseller"],   unit: "per pc", unitPrice: 60 },
      { name: "Double Choco Muffin",   emoji: "🍫", desc: "Rich double chocolate muffin — deeply indulgent",         badges: ["popular"],      unit: "per pc", unitPrice: 70 },
      { name: "Banana Walnut Muffin",  emoji: "🍌", desc: "Moist banana muffin with crunchy walnut topping",         badges: [],               unit: "per pc", unitPrice: 65 },
      { name: "Red Velvet Cupcake",    emoji: "❤️", desc: "Mini red velvet with cream cheese swirl",                 badges: ["hot"],          unit: "per pc", unitPrice: 80 },
      { name: "Chocolate Cupcake",     emoji: "🍫", desc: "Chocolate sponge with dark ganache frosting",             badges: [],               unit: "per pc", unitPrice: 75 },
      { name: "Vanilla Cupcake",       emoji: "🤍", desc: "Classic vanilla with rainbow sprinkle buttercream",       badges: [],               unit: "per pc", unitPrice: 70 },
      { name: "Lemon Poppy Muffin",    emoji: "🍋", desc: "Zesty lemon muffin with poppy seeds",                     badges: ["new"],          unit: "per pc", unitPrice: 65 },
      { name: "Carrot Cake Cupcake",   emoji: "🥕", desc: "Spiced carrot with cream cheese frosting",                badges: ["healthy","new"],unit: "per pc", unitPrice: 75 },
    ]
  },
  {
    id: "drinks", label: "Drinks & Hot Beverages", icon: "cup", iconBg: "#E3F2FD", iconColor: "#0D47A1",
    items: [
      { name: "Freshly Brewed Coffee", emoji: "☕", desc: "Filter coffee made with single-origin beans",             badges: ["popular"],              unit: "per cup",    unitPrice: 80  },
      { name: "Matcha Latte",          emoji: "🍵", desc: "Japanese ceremonial matcha with steamed milk",            badges: ["new", "trending"],      unit: "per cup",    unitPrice: 120 },
      { name: "Hot Chocolate",         emoji: "🍫", desc: "Rich Belgian chocolate with steamed milk foam",           badges: ["bestseller"],           unit: "per cup",    unitPrice: 110 },
      { name: "Strawberry Milkshake",  emoji: "🍓", desc: "Thick shake blended with fresh strawberries",             badges: [],                       unit: "per glass",  unitPrice: 130 },
      { name: "Mango Lassi",           emoji: "🥭", desc: "Thick Alphonso mango yoghurt blend",                      badges: ["seasonal"],             unit: "per glass",  unitPrice: 90  },
      { name: "Cold Brew Coffee",      emoji: "🧊", desc: "18-hour cold-brewed smooth coffee",                       badges: ["popular"],              unit: "per bottle", unitPrice: 150 },
    ]
  },
]

export const BADGE_LABELS: Record<string, { cls: string; label: string }> = {
  bestseller: { cls: "badge-best",    label: "Bestseller" },
  popular:    { cls: "badge-best",    label: "Popular"    },
  new:        { cls: "badge-new",     label: "New"        },
  hot:        { cls: "badge-hot",     label: "Hot"        },
  trending:   { cls: "badge-hot",     label: "Trending"   },
  seasonal:   { cls: "badge-new",     label: "Seasonal"   },
  eggless:    { cls: "badge-egg",     label: "Eggless"    },
  healthy:    { cls: "badge-egg",     label: "Healthy"    },
}

export function getBasePrice(item: MenuItem): number {
  if (item.from)       return item.from
  if (item.unitPrice)  return item.unitPrice
  return item.p500 ?? 0
}
