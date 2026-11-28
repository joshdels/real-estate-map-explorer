import { isProductionMode } from "@/lib/runtime-mode";

/** Single source for brand copy. Rename the product here, not in components. */
export const brand = Object.freeze({
  name: "Smart Property Solutions",
  shortName: "SPS",
  tagline: "Development land, clearly mapped",
  positioning:
    "Show development land with the location, size, photos, access, and site details buyers need.",
  storyTitle: "Help buyers understand the site before they visit.",
  story:
    "Clear site facts help developers reach more buyers. Buyers can review the land on the map and plan a visit when the site fits their needs.",
  problem:
    "A name, phone number, and pin are not enough for buyers to understand a development site.",
  risk:
    "Missing details lead to repeat questions and site visits from buyers who are not ready.",
  solution:
    "Show the boundary, access, utilities, photos, plans, and price on one map. Trusted engineers can help prepare the site information.",
  win:
    "Reach more prepared buyers and use site visits for serious interest.",
  home: Object.freeze({
    heroTitle: "Find land on the map. Sell land to ready buyers.",
    heroLead:
      "See each lot on a satellite map with its size, price, access, and photos. Buyers decide before they visit. Sellers reach people who are ready.",
    problemTitle: "A pin and a phone number are not enough.",
    problemLead:
      "Buyers want to know what the land is before they drive out to see it.",
    problems: Object.freeze([
      Object.freeze({
        title: "Hard to picture the land",
        body: "A name and a map pin do not show the shape, size, or what sits around the lot.",
      }),
      Object.freeze({
        title: "Too many back and forth questions",
        body: "Buyers ask the same things again and again before they feel ready to visit.",
      }),
      Object.freeze({
        title: "Wasted site visits",
        body: "People drive out to lots that were never a fit, and sellers lose the day.",
      }),
    ]),
    guideTitle: "One clear map for land in the Philippines.",
    guideLead:
      "We put each lot on a satellite map tied to official region, province, and city areas. Buyers compare land in a place they know. Sellers show the full site in one view.",
    stepsTitle: "How it works",
    steps: Object.freeze([
      Object.freeze({
        title: "Open the map",
        body: "Search by region, province, and city. See the land that is available.",
      }),
      Object.freeze({
        title: "Choose a lot",
        body: "Tap a lot to see its size, price, access, utilities, and photos.",
      }),
      Object.freeze({
        title: "List your land",
        body: "Make a seller profile and place your lot on the map for buyers to find.",
      }),
    ]),
    benefitsTitle: "Clear land, better decisions.",
    benefits: Object.freeze([
      Object.freeze({
        title: "See the whole site",
        body: "Boundary, access, and nearby roads on one map, not just a point.",
      }),
      Object.freeze({
        title: "Compare lots side by side",
        body: "Size and price are easy to read, so buyers shortlist faster.",
      }),
      Object.freeze({
        title: "Reach ready buyers",
        body: "Site visits happen when the land already fits what the buyer needs.",
      }),
    ]),
    buyerCtaTitle: "Looking for land?",
    buyerCtaLead: "Open the map and find a lot in a place you know.",
    sellerCtaTitle: "Have land to sell?",
    sellerCtaLead: "Add the location and the details buyers need. Reach more of them.",
  }),
  sampleNotice: isProductionMode
    ? ""
    : "All lots, sellers, reviews, and prices are fictional samples. Check all details before making a decision.",
  boundaryCredit:
    "Administrative outlines are simplified and are not legal or surveyed boundaries.",
});
