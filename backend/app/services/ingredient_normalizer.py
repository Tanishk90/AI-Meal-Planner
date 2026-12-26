import re

# Filler descriptors frequently returned by vision models or typed by users
DESCRIPTOR_WORDS = {
    "fresh",
    "organic",
    "raw",
    "ripe",
    "whole",
    "large",
    "medium",
    "small",
    "baby",
    "chopped",
    "diced",
    "sliced",
    "minced",
    "grated",
    "crushed",
    "shredded",
    "canned",
    "tinned",
    "frozen",
    "dried",
    "cooked",
    "boiled",
    "roasted",
    "toasted",
    "unsalted",
    "salted",
    "extra",
    "virgin",
    "plain",
    "low-fat",
    "low",
    "fat",
    "full-fat",
    "packed",
    "bunch",
    "bunches",
    "clove",
    "cloves",
    "sprig",
    "sprigs",
    "piece",
    "pieces",
}

# Canonical mapping from common variants, Indian/UK/US synonyms, and plurals
INGREDIENT_ALIASES: dict[str, str] = {
    # Produce & Indian vegetables
    "tomatoes": "tomato",
    "roma tomato": "tomato",
    "roma tomatoes": "tomato",
    "cherry tomato": "tomato",
    "cherry tomatoes": "tomato",
    "plum tomato": "tomato",
    "plum tomatoes": "tomato",
    "onions": "onion",
    "red onion": "onion",
    "red onions": "onion",
    "yellow onion": "onion",
    "yellow onions": "onion",
    "white onion": "onion",
    "white onions": "onion",
    "potatoes": "potato",
    "russet potato": "potato",
    "russet potatoes": "potato",
    "yukon gold potato": "potato",
    "sweet potatoes": "sweet potato",
    "carrots": "carrot",
    "cucumbers": "cucumber",
    "english cucumber": "cucumber",
    "spinach leaves": "spinach",
    "baby spinach": "spinach",
    "palak": "spinach",
    "coriander": "cilantro",
    "coriander leaves": "cilantro",
    "dhania": "cilantro",
    "cilantro leaves": "cilantro",
    "capsicum": "bell pepper",
    "green capsicum": "bell pepper",
    "red capsicum": "bell pepper",
    "yellow capsicum": "bell pepper",
    "bell peppers": "bell pepper",
    "green bell pepper": "bell pepper",
    "red bell pepper": "bell pepper",
    "yellow bell pepper": "bell pepper",
    "orange bell pepper": "bell pepper",
    "green chilli": "green chili",
    "green chillies": "green chili",
    "green chilies": "green chili",
    "hari mirch": "green chili",
    "serrano pepper": "green chili",
    "jalapeno": "green chili",
    "chili": "green chili",
    "chillies": "green chili",
    "chilies": "green chili",
    "scallion": "spring onion",
    "scallions": "spring onion",
    "green onion": "spring onion",
    "green onions": "spring onion",
    "spring onions": "spring onion",
    "aubergine": "eggplant",
    "brinjal": "eggplant",
    "eggplants": "eggplant",
    "bhindi": "okra",
    "ladyfinger": "okra",
    "lady finger": "okra",
    "ladyfingers": "okra",
    "cauliflower florets": "cauliflower",
    "gobi": "cauliflower",
    "broccoli florets": "broccoli",
    "mushrooms": "mushroom",
    "button mushroom": "mushroom",
    "button mushrooms": "mushroom",
    "cremini mushroom": "mushroom",
    "cremini mushrooms": "mushroom",
    "peas": "green peas",
    "green peas": "green peas",
    "matar": "green peas",
    "green pea": "green peas",
    "sweet corn": "corn",
    "corn kernels": "corn",
    "avocados": "avocado",
    "lemons": "lemon",
    "lemon juice": "lemon",
    "limes": "lime",
    "lime juice": "lime",
    "garlic bulb": "garlic",
    "garlic paste": "garlic",
    "ginger root": "ginger",
    "ginger paste": "ginger",
    "ginger garlic paste": "ginger",
    "basil leaves": "basil",
    "mint leaves": "mint",
    "pudina": "mint",
    "curry leaf": "curry leaves",
    # Fruits
    "bananas": "banana",
    "apples": "apple",
    "berries": "berry",
    "strawberries": "berry",
    "strawberry": "berry",
    "blueberries": "berry",
    "blueberry": "berry",
    "raspberries": "berry",
    "mixed berries": "berry",
    # Dairy & proteins
    "eggs": "egg",
    "brown egg": "egg",
    "brown eggs": "egg",
    "white egg": "egg",
    "white eggs": "egg",
    "whole milk": "milk",
    "skim milk": "milk",
    "2% milk": "milk",
    "dairy milk": "milk",
    "curd": "yogurt",
    "dahi": "yogurt",
    "greek yogurt": "yogurt",
    "plain yogurt": "yogurt",
    "natural yogurt": "yogurt",
    "cottage cheese": "paneer",
    "indian cottage cheese": "paneer",
    "cheddar": "cheese",
    "cheddar cheese": "cheese",
    "mozzarella": "cheese",
    "mozzarella cheese": "cheese",
    "parmesan": "cheese",
    "parmesan cheese": "cheese",
    "shredded cheese": "cheese",
    "heavy cream": "cream",
    "whipping cream": "cream",
    "fresh cream": "cream",
    "malai": "cream",
    "clarified butter": "ghee",
    "salted butter": "butter",
    "unsalted butter": "butter",
    "chicken breasts": "chicken breast",
    "chicken": "chicken breast",
    "salmon fillet": "salmon",
    "salmon fillets": "salmon",
    # Legumes, grains & pantry
    "chickpeas": "chickpea",
    "garbanzo beans": "chickpea",
    "garbanzo": "chickpea",
    "chana": "chickpea",
    "kabuli chana": "chickpea",
    "kidney beans": "rajma",
    "red kidney beans": "rajma",
    "black beans": "black bean",
    "yellow lentils": "lentil",
    "toor dal": "lentil",
    "moong dal": "lentil",
    "lentils": "lentil",
    "dal": "lentil",
    "red lentils": "red lentil",
    "masoor dal": "red lentil",
    "oats": "oats",
    "oat": "oats",
    "rolled oats": "oats",
    "oatmeal": "oats",
    "quick oats": "oats",
    "flattened rice": "poha",
    "beaten rice": "poha",
    "semolina": "rava",
    "sooji": "rava",
    "suji": "rava",
    "gram flour": "besan",
    "chickpea flour": "besan",
    "whole wheat flour": "wheat flour",
    "atta": "wheat flour",
    "all purpose flour": "flour",
    "all-purpose flour": "flour",
    "maida": "flour",
    "basmati rice": "rice",
    "white rice": "rice",
    "cooked rice": "rice",
    "brown rice": "rice",
    "arborio rice": "rice",
    "quinoa": "quinoa",
    "spaghetti": "pasta",
    "penne": "pasta",
    "macaroni": "pasta",
    "bread slices": "bread",
    "toast": "bread",
    "sandwich bread": "bread",
    "sourdough": "bread",
    "sourdough bread": "bread",
    "tortillas": "tortilla",
    "flour tortilla": "tortilla",
    "corn tortilla": "tortilla",
    "wraps": "tortilla",
    "tortilla wrap": "tortilla",
    # Spices & condiments
    "cumin seeds": "cumin",
    "jeera": "cumin",
    "ground cumin": "cumin",
    "mustard seeds": "mustard seed",
    "rai": "mustard seed",
    "turmeric powder": "turmeric",
    "haldi": "turmeric",
    "red chili powder": "chili powder",
    "cayenne": "chili powder",
    "paprika": "chili powder",
    "coriander powder": "ground coriander",
    "dhania powder": "ground coriander",
    "olive oil": "oil",
    "vegetable oil": "oil",
    "cooking oil": "oil",
    "sunflower oil": "oil",
    "coconut milk": "coconut milk",
    "soya sauce": "soy sauce",
    "peanuts": "peanut",
    "peanut butter": "peanut butter",
    "honey": "honey",
    "maple syrup": "honey",
    "cinnamon": "cinnamon",
    "vanilla extract": "vanilla",
}

IRREGULAR_SINGULARS: dict[str, str] = {
    "berries": "berry",
    "chillies": "chili",
    "chilies": "chili",
    "tomatoes": "tomato",
    "potatoes": "potato",
    "leaves": "leaf",
    "loaves": "loaf",
}


def _simple_singularize(word: str) -> str:
    if word in IRREGULAR_SINGULARS:
        return IRREGULAR_SINGULARS[word]
    if len(word) > 4 and word.endswith("ies"):
        return word[:-3] + "y"
    if len(word) > 4 and word.endswith("oes"):
        return word[:-2]
    if len(word) > 3 and word.endswith("s") and not word.endswith(("ss", "us", "is")):
        return word[:-1]
    return word


def normalize_ingredient(raw_name: str) -> str:
    """Normalize an ingredient name for reliable matching across AI, user edits, and recipes."""
    if not raw_name:
        return ""

    cleaned = raw_name.lower().strip()
    # Remove parenthetical notes like "(optional)" or "(chopped)"
    cleaned = re.sub(r"\([^)]*\)", " ", cleaned)
    # Replace punctuation except hyphens with spaces
    cleaned = re.sub(r"[^a-z0-9\s-]", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()

    if not cleaned:
        return ""

    # Direct alias lookup before stripping descriptors (e.g., "red onion", "green bell pepper")
    if cleaned in INGREDIENT_ALIASES:
        return INGREDIENT_ALIASES[cleaned]

    # Strip leading/trailing descriptor words
    tokens = [tok for tok in cleaned.split(" ") if tok and tok not in DESCRIPTOR_WORDS]
    if not tokens:
        tokens = cleaned.split(" ")

    phrase = " ".join(tokens)
    if phrase in INGREDIENT_ALIASES:
        return INGREDIENT_ALIASES[phrase]

    # Singularize last token and check alias again
    singular_tokens = tokens[:-1] + [_simple_singularize(tokens[-1])]
    singular_phrase = " ".join(singular_tokens)
    if singular_phrase in INGREDIENT_ALIASES:
        return INGREDIENT_ALIASES[singular_phrase]

    return singular_phrase


def normalize_ingredient_list(items: list[str]) -> list[str]:
    """Normalize and deduplicate a list of ingredient names while preserving order."""
    seen: set[str] = set()
    normalized: list[str] = []
    for item in items:
        norm = normalize_ingredient(item)
        if norm and norm not in seen:
            seen.add(norm)
            normalized.append(norm)
    return normalized
