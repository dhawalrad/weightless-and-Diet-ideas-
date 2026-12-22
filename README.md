# Weightless and diet ideas

A weight loss and lifestyle app for the UK and India that keeps food varied. You pick which of six everyday situations sounds like you, and the app adapts.

## Try it

Open `index.html` in a browser. There is nothing to install.

## What is in this version

- **Eat now**: three meal ideas for home, work or a shop, filtered by time, country, diet and allergies.
- **Log**: one tap for a suggested meal or a repeat, a quick rough entry for anything else, and simple habits.
- **My week**: a seven-day view with no streaks, a smoothed weight line and a reset after an off-plan meal.

| Persona | What the app changes |
| --- | --- |
| Time-poor professional | Ready-to-eat food first, five minutes at most, weekly averages |
| Busy working parent | 15-minute family meals, how to plate yours, shopping list by aisle |
| Shift worker | The day starts when they wake, night shift ideas and tips |
| Burned-out tracker | Habit ticks first, calories hidden, reset on the first screen |
| Older adult, 55 to 70 | Larger text, familiar meals with more protein, strength and walking |
| Weight loss medication | Maintenance, small high-protein meals, waist, strength and hunger check-ins |

## Safety rules in the code

- Diet and allergy choices are never relaxed when ideas run short.
- Calorie targets under 1,400 are refused, and the app never works one out.
- Under 18s cannot continue. Pregnancy, breastfeeding or an eating disorder turns off calories, protein goals and weight.
- With a medical condition, no protein goal is set automatically.

A dietitian has not reviewed the content yet. That should happen before other people use it.

## Data

Calories and protein are worked out from the ingredients, using USDA SR Legacy (via TempoLife's food dataset, tempolife.app, CC-BY-4.0) and the Indian Food Composition Tables 2017. Each source is named in `data/ingredients.js`. Shop names show where this kind of food is usually sold; stock and prices are not checked.

What people enter stays in their own browser. The page loads one font from Google Fonts.

## Change it

- `data/personas.js`: the six personas and what each one changes
- `data/ideas.js`: meal ideas
- `js/logic.js`: rules, with tests in `tests/`
- `js/app.js`, `css/app.css`: screens

Run the tests with `node --test tests/logic.test.js` (Node 20 or later).
