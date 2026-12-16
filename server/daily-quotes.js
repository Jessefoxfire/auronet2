/* Reviewed uplifting excerpts, verified against Ashram publications on 23 November 2026.
   Selection uses only this allowlist: no live scraping or generated quotations. */
export const DAILY_QUOTES = [
  {
    "id": "uplifting-01",
    "quote": "Keep a cheerful mind and a peaceful heart.",
    "quoteAuthor": "The Mother",
    "quoteSourceUrl": "https://library.sriaurobindoashram.org/mother/cwm14/chapter/33/",
    "quoteSourceTitle": "Words of the Mother–II, Happiness and Joy"
  },
  {
    "id": "uplifting-02",
    "quote": "All can be done if the god-touch is there.",
    "quoteAuthor": "Sri Aurobindo",
    "quoteSourceUrl": "https://www.sriaurobindoashram.org/sriaurobindo/downloadpdf.php?id=43#page=25",
    "quoteSourceTitle": "Savitri, Book One, Canto I, p. 3"
  },
  {
    "id": "uplifting-03",
    "quote": "In progress lies true joy.",
    "quoteAuthor": "The Mother",
    "quoteSourceUrl": "https://library.sriaurobindoashram.org/mother/cwm14/chapter/50/",
    "quoteSourceTitle": "Words of the Mother–II, Progress and Perfection in Work"
  },
  {
    "id": "uplifting-04",
    "quote": "Your soul blossoms to the Light as a flower opens to the sun.",
    "quoteAuthor": "The Mother",
    "quoteSourceUrl": "https://library.sriaurobindoashram.org/mother/cwm14/chapter/56/",
    "quoteSourceTitle": "Words of the Mother–II, The Soul"
  },
  {
    "id": "uplifting-05",
    "quote": "All’s miracle here and can by miracle change.",
    "quoteAuthor": "Sri Aurobindo",
    "quoteSourceUrl": "https://www.sriaurobindoashram.org/sriaurobindo/downloadpdf.php?id=43#page=107",
    "quoteSourceTitle": "Savitri, Book One, Canto V, p. 85"
  },
  {
    "id": "uplifting-06",
    "quote": "It is by combined and patient effort that all good work is done.",
    "quoteAuthor": "The Mother",
    "quoteSourceUrl": "https://library.sriaurobindoashram.org/mother/cwm14/chapter/50/",
    "quoteSourceTitle": "Words of the Mother–II, Progress and Perfection in Work"
  },
  {
    "id": "uplifting-07",
    "quote": "In the silence of our heart there is always peace and joy.",
    "quoteAuthor": "The Mother",
    "quoteSourceUrl": "https://library.sriaurobindoashram.org/mother/cwm14/chapter/24/",
    "quoteSourceTitle": "Words of the Mother–II, Peace and Silence"
  },
  {
    "id": "uplifting-08",
    "quote": "The sunlit path is not altogether a fable.",
    "quoteAuthor": "Sri Aurobindo",
    "quoteSourceUrl": "https://library.sriaurobindoashram.org/sriaurobindo/cwsa29/chapter/45/",
    "quoteSourceTitle": "Letters on Yoga–II, Bhakti Yoga and Vaishnavism"
  },
  {
    "id": "uplifting-09",
    "quote": "Try to be happy—immediately you will be closer to the Light.",
    "quoteAuthor": "The Mother",
    "quoteSourceUrl": "https://library.sriaurobindoashram.org/mother/cwm14/chapter/33/",
    "quoteSourceTitle": "Words of the Mother–II, Happiness and Joy"
  },
  {
    "id": "uplifting-10",
    "quote": "The joy of effort, the aspiration for progress must be enough in themselves, quite independent of the result.",
    "quoteAuthor": "The Mother",
    "quoteSourceUrl": "https://library.sriaurobindoashram.org/mother/cwm09/chapter/71/",
    "quoteSourceTitle": "Questions and Answers 1957–1958, 23 April 1958"
  },
  {
    "id": "uplifting-11",
    "quote": "Light, Peace, Force, Ananda constitute the spiritual consciousness; if they are not among the major experiences, what are?",
    "quoteAuthor": "Sri Aurobindo",
    "quoteSourceUrl": "https://library.sriaurobindoashram.org/sriaurobindo/cwsa30/chapter/48/",
    "quoteSourceTitle": "Letters on Yoga–III, The Descent of the Higher Powers"
  },
  {
    "id": "uplifting-12",
    "quote": "Any sincere attempt to bring peace and unity among men is welcome in Auroville.",
    "quoteAuthor": "The Mother",
    "quoteSourceUrl": "https://library.sriaurobindoashram.org/mother/cwm13/chapter/27/",
    "quoteSourceTitle": "Words of the Mother–I, Aims and Principles"
  },
  {
    "id": "uplifting-13",
    "quote": "Let us do our best in all circumstances, leaving the result to the Divine’s decision.",
    "quoteAuthor": "The Mother",
    "quoteSourceUrl": "https://library.sriaurobindoashram.org/mother/cwm14/chapter/22/",
    "quoteSourceTitle": "Words of the Mother–II, Surrender to the Divine Will"
  },
  {
    "id": "uplifting-14",
    "quote": "May the New Light illumine your thoughts and your lives, govern your hearts and guide your action.",
    "quoteAuthor": "The Mother",
    "quoteSourceUrl": "https://library.sriaurobindoashram.org/mother/cwm15/chapter/13/",
    "quoteSourceTitle": "Words of the Mother–III, Messages"
  }
];
// One-day editorial selections use the India calendar and do not shift the rotation.
const DATED_QUOTES={
 '2026-12-17':{
  id:'community-2026-12-17',
  quote:'Reminder that we live on a planet where trees warn each other of danger through a fungal network. Where octopuses dream. Where elephants return to the bones of the deceased and stand over them in silence. Where bees use dance to communicate where to fly and where the flower is. Where crows remember the faces of people who were cruel to them and pass this memory to their children. Where ants build cities. Where cats purr at a frequency that accelerates the healing of bones. Where, after a forest fire, the first thing the earth does is grow flowers.',
  quoteAuthor:'Author unknown',quoteSourceUrl:'',quoteSourceTitle:''
 }
};
export function quoteOfDay(now=new Date()) {
 const date=new Date(now);if(!Number.isFinite(date.getTime()))throw new TypeError('A valid date is required.');
 const istMs=date.getTime()+19800000,day=Math.floor(istMs/86400000);
 const quoteDate=new Date(day*86400000).toISOString().slice(0,10),quote=DATED_QUOTES[quoteDate]||DAILY_QUOTES[((day%DAILY_QUOTES.length)+DAILY_QUOTES.length)%DAILY_QUOTES.length];
 return {...quote,quoteId:quote.id,quoteDate,quoteNextUpdateAt:new Date((day+1)*86400000-19800000).toISOString()};
}
