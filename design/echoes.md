# Echoes of the Perihelion

Open `index.html` and choose **First Landing**. The guided opening uses Canopy Swarm and Green for the first duel. Skip guidance to use the selected deck immediately. After sector one, the deck shown on the title screen applies to each new briefing.

## What carries over

- Winning a story battle saves the next briefing, decisions, recovered records and last transmission in this browser. Reloading during a battle returns to the previous checkpoint. Sector Select awards the same medals and leaves the story checkpoint alone.
- The three Black Box records are evidence. Borrowing their cards adds three cards to the current battle only. Recovering the records never depends on drawing the cards.
- Each field objective is optional. Victory advances the story even when the courier falls, the archive goes dark or the ridges are lost.
- Expedition Draft has its own save. Undo restores the deck and offers from before the pick, including any refit. Launch locks the deck. The first defeat or concession spends the expedition’s one retry. The second ends the run.

## Playtest questions

1. Before deploying Seedcaster, can a new player point to the Sprout’s destination and explain the benefit of staffing the center? On cycle two, can they tell what Graft changes and what moving costs?
2. At the end of the second mission, ask which opening choice changed the board. Revisit this question after the Spire to see if the player remembers the earlier decisions.
3. Before the bloom, ask which lanes are in danger and whether the player plans to hold both. After it resolves, ask what happened. If protecting both feels compulsory, compare with a version that keeps both Monoliths for the whole battle.
4. In Draft, ask the player to count their locations before inspecting Venture Agent. Check that they can read all three cards without committing, then undo a pick and see the original offers.

## Regression checks

Run `node test/echoes.js` from the project root. It checks the guided sequence, story saves, objective outcomes, direct combat previews and draft transitions. It also runs 392 Commander duels across the 28 presets. The simulations play normal openings with two sets of campaign decisions. The tutorial has its own scripted checks. These runs catch rule and state failures. Human playtests are still needed to judge difficulty and clarity.
