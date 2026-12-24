// Places to look at from close by. at: where you stand and what you look at [x, y, z, x, y, z, lens].
// tests/sim.test.mjs checks that nobody stands inside a wall.
export const SPOTS = [
  { city: "Paris", title: "The iron tower", line: "A thousand beams, each one with its own lattice. In a blackout only the red light on top stays on.", at: [-505, 30, -318, -592, 88, -430, 58] },
  { city: "Paris", title: "The arch", line: "Twelve avenues meet here. Count the zebra crossings.", at: [-1092, 6, -400, -1120, 21, -470, 60] },
  { city: "Paris", title: "The hospital", line: "Five agents run the city, this one plans the beds. When the grid fails, it lives on generators.", at: [-904, 14, -436, -902, 27, -545, 60] },
  { city: "New York", title: "The avenue", line: "Street level. The windows are real rooms, look inside.", at: [-100, 6, -452, -100, 12, -600, 62] },
  { city: "New York", title: "The bank", line: "One agent decides here which card payments are genuine.", at: [70, 236, -458, -34, 258, -640, 54] },
  { city: "London", title: "The clock", line: "It shows the time of the evening in the game.", at: [-345, 48, 388, -331, 64, 450, 45] },
  { city: "London", title: "The wheel", line: "It turns as long as the trains have power.", at: [-40, 34, 380, -120, 66, 464, 58] },
  { city: "London", title: "The station", line: "One agent sets the gap between the trains. Too small, and they can't stop in time.", at: [-432, 34, 548, -520, 14, 640, 55] },
  { city: "Tokyo", title: "The neon street", line: "Every sign goes out when its block loses power.", at: [877, 4, -698, 857, 13, -600, 66] },
  { city: "Tokyo", title: "The red tower", line: "It stands next to the power plant, so it goes dark last.", at: [762, 12, -410, 640, 84, -455, 62] },
  { city: "Tokyo", title: "The power plant", line: "The heart of the city. One wrong number from the AI, and everything ends here.", at: [852, 36, -118, 950, 42, -300, 52] },
  { city: "Dubai", title: "The fountains", line: "They show you if the water agent is doing its job.", at: [700, 20, 560, 600, 26, 650, 56] },
  { city: "Dubai", title: "The needle", line: "Twice as high as the tower in Paris.", at: [745, 20, 610, 610, 225, 760, 74] },
  { city: "Dubai", title: "The sail", line: "The first lights you see when you come from the sea.", at: [392, 20, 372, 250, 92, 505, 62] },
];
export const CITIES = [...new Set(SPOTS.map((s) => s.city))];
