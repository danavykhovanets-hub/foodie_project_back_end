-- Add the column as nullable so existing categories can be filled first
ALTER TABLE "Category" ADD COLUMN "description" TEXT;

-- Fill existing categories
UPDATE "Category" AS c
SET "description" = v.description
FROM (VALUES
  ('Beef', 'Discover the rich depth of beef, where slow-cooked tenderness and bold flavors turn every meal into a hearty celebration.'),
  ('Breakfast', 'Start your morning with inspiration, where simple ingredients and warm aromas set a bright mood for the whole day.'),
  ('Chicken', 'Explore the endless versatility of chicken, from crispy golden classics to tender dishes filled with fragrant spices.'),
  ('Dessert', 'Go on a taste journey, where every sip is a sophisticated creative chord, and every dessert is an expression of the most refined gastronomic desires.'),
  ('Goat', 'Enjoy the distinctive character of goat, where time-honored recipes and aromatic spices reveal a deep and memorable taste.'),
  ('Lamb', 'Savor the noble taste of lamb, where fragrant herbs and patient cooking create dishes worthy of a special occasion.'),
  ('Miscellaneous', 'Step beyond the familiar, where unexpected combinations and original ideas open up new culinary discoveries.'),
  ('Pasta', 'Feel the spirit of Italian comfort, where perfectly cooked pasta meets silky sauces and generous flavors.'),
  ('Pork', 'Indulge in juicy and tender pork, where crispy crusts and savory glazes bring warmth to every table.'),
  ('Seafood', 'Dive into the freshness of the sea, where delicate textures and bright notes capture the taste of the coast.'),
  ('Side', 'Complete your meal with the perfect accent, where simple sides add color, texture and harmony to every plate.'),
  ('Soup', 'Warm up with comforting soups, where rich broths and fresh ingredients blend into a cozy taste of home.'),
  ('Starter', 'Open your meal with elegance, where light bites and vivid flavors awaken the appetite for what comes next.'),
  ('Vegan', 'Celebrate the generosity of nature, where vibrant plant-based ingredients come together in fresh and nourishing dishes.'),
  ('Vegetarian', 'Enjoy the colorful world of vegetarian cuisine, where garden vegetables, grains and cheeses shine in every recipe.')
) AS v(name, description)
WHERE c."name" = v.name;

-- Fails if any category is left without a description
ALTER TABLE "Category" ALTER COLUMN "description" SET NOT NULL;