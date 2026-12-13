/* Chef meal photos: public/chef/<recipe slug>.webp, 720px squares from Unsplash (free licence, credit shown on the recipe). */
export interface ChefPhoto { by: string; user: string; id: string; own?: boolean } // own = Chris's own photo, no Unsplash credit

export const CHEF_PHOTOS: Record<string, ChefPhoto> = {
  "chicken-broccoli-bbq": { by: "Fernando Aguilar", user: "feraguilar", id: "-zdOjihEJLY" },
  "mexican-bowl": { by: "Krisna Putra Pratama", user: "krisnapepe", id: "BQ7q5csi3wU" },
  "turkey-potato-bowl": { by: "Marlom Veloso", user: "marlomveloso", id: "Y8e1EVwu3lA" },
  "ahi-rice-asparagus": { by: "Tim Bish", user: "tjsocoz", id: "VsO1gbqgeok" },
  "poke-bowl": { by: "Sergio Mena Ferreira", user: "sergiomenamx", id: "ounjBTyK6VY" },
  "tikka-masala": { by: "Abdelrahman Muhammed", user: "abdo_muhammed", id: "nMMbu34xFiM" },
  "smash-burger": { by: "Bilal Rana", user: "billa029rana", id: "rety0WWquRE" },
  "ramen-spinach-egg": { by: "Bimo Agmi", user: "bybimoagmi", id: "cjClCG-gEh4" },
  "tilapia-mash-green-beans": { by: "David B Townsend", user: "dbtownsend", id: "AnC569NdAJc" },
  "turkey-gyro": { by: "Bruna Santos", user: "brunafisantos", id: "TlJMk-f73lw" },
  "tuna-salmon-sardine-sandwich": { by: "Youjeen Cho", user: "youjeencho", id: "sBKLiRiunK0" },
  "shaved-steak-sandwich": { by: "Yoad Shejtman", user: "yoadsh", id: "7QArL0IMyBM" },
  "chickpea-penne-meat-sauce": { by: "Orkun Orcan", user: "orkunorcan", id: "w0GyGNyGo6Y" },
  "pot-roast": { by: "ThermoPro", user: "thermopro", id: "Fpq12Oc2wM4" },
  "peanut-ramen": { by: "Riccardo Bergamini", user: "deram31", id: "Xe14NrSK9io" },
  "chickpea-mac-turkey": { by: "Aditya Sethia", user: "aditya_sethia_97", id: "t31bJoDR3ec" },
  "steak-eggs-potatoes": { by: "Hybrid Storytellers", user: "hybridstorytellers", id: "DRf5fhBCAhM" },
  "eggs-cottage-cheese-toast": { by: "Nick Kimel", user: "nickkimel", id: "uTT5PK3mXc4" },
  "meatball-snack-bowls": { by: "Kris Tian", user: "kris_tian", id: "ESwjkyuY-Sg" },
  // 2026-12-11, Chris picked B, B, A
  "sausage-egg-muffin": { by: "Wright Brand Bacon", user: "wrightbrand", id: "Vs7xQTZG-Bk" },
  "blt": { by: "Seriously Low Carb", user: "seriouslylowcarb", id: "FZ4y_IDUJ6w" },
  "mexican-night-3-ways": { by: "Federico Ramirez", user: "peryco", id: "Zggo6DP_P88" },
  // 2026-12-11, snack tiles + shrimp roll, Chris picked them on the Chef picks page
  "greek-yogurt-bowl": { by: "Julian Hochgesang", user: "julianhochgesang", id: "1YsJ-d45ud0" },
  "roasted-edamame": { by: "Alimentos Fotogénicos", user: "alimentosfotogenicos", id: "l4Q5G_9sBQI" },
  "evening-sweet-greek-yogurt-light-syrup": { by: "Lee Milo", user: "miloleetw", id: "9WXjgDoKl3c" },
  "hummus-celery-or-cucumber": { by: "cleo stracuzza", user: "cleostra", id: "ofmA7DNpBys" },
  "shrimp-roll": { by: "Jonathan Cooper", user: "theshuttervision", id: "mrErGYCWiZk" },
  "cottage-cheese-plain": { by: "Chris", user: "", id: "", own: true },
  "tuna-salad-toast": { by: "Chris", user: "", id: "", own: true },
  "deli-sandwich": { by: "Chris", user: "", id: "", own: true },
  "avocado-toast": { by: "Chris", user: "", id: "", own: true },
  "avocado-toast-snack": { by: "Chris", user: "", id: "", own: true },
  "peanut-butter-toast-half-a-pb-sandwich": { by: "Chris", user: "", id: "", own: true },
  // 2026-12-12, Chris picked pesto B, egg toast A, quesadilla C on Chef picks round 6; carbonara A on round 7
  "pesto-penne": { by: "obaidah mujahed", user: "obaidah97", id: "ECjLpPbTZVU" },
  "egg-toast-sandwich": { by: "Jonathan Pielmayer", user: "jonathanpielmayer", id: "FQWtCUiE4GM" },
  "pasta-egg-pan": { by: "Gianluca Gerardi", user: "foodography", id: "FCqxyKU-lr4" },
  "cheese-quesadilla": { by: "Gaby Aziz", user: "gabyaziz", id: "4kN83l4Gc6Q" },
  // 2026-12-12, Chris picked burrito A on Chef picks round 8
  "breakfast-burritos": { by: "Mikey Frost", user: "frostyfilmsandphoto", id: "bmXDqfPf4Vo" },
  // 2026-12-12, Chris picked mac D on Chef picks round 9
  "mac-n-cheese": { by: "Md Shohan Ridoy", user: "cherrylake", id: "OYqXprumKqM" },
  // 2026-12-12, Chris picked salmon C on Chef picks round 10
  "gochujang-salmon-bowl": { by: "Mahbub Majid", user: "mahbubmjd", id: "gM1f9RI-eIo" },
  // 2026-12-13, Chris picked tofu B, BBQ tofu B, pork B, pizza A, buffalo C on Chef picks round 11
  "crispy-tofu-bowl": { by: "Farhad Ibrahimzade", user: "ferhadd", id: "ZipYER3NLhY" },
  "bbq-tofu-bites": { by: "Haberdoedas", user: "haberdoedas", id: "JhvhLg1Y4XU" },
  "pork-loin-3-ways": { by: "Andrew Relf", user: "andrew_relf", id: "qEzLiabQe8M" },
  "pizza-night": { by: "David Foodphototasty", user: "phototastyfood", id: "xIqVfW8XUt4" },
  "buffalo-tofu-bites": { by: "CR", user: "cr029", id: "rusuZLFWaBc" },
}

/* A meal that shares its recipe with other meals can have its own photo: meal id → photo key above. */
export const MEAL_PHOTO: Record<string, string> = { m52: "bbq-tofu-bites", m55: "buffalo-tofu-bites" }

export const photoSrc = (slug: string) => (CHEF_PHOTOS[slug] ? `/chef/${slug}.webp` : null)
export const photoCredit = (slug: string) => {
  const p = CHEF_PHOTOS[slug]
  return p && !p.own ? { name: p.by, profile: `https://unsplash.com/@${p.user}?utm_source=chrishornak&utm_medium=referral`, unsplash: `https://unsplash.com/?utm_source=chrishornak&utm_medium=referral` } : null
}
