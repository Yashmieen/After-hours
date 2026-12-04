export const BUSINESS_TYPE_OPTIONS = [
  "Sole Proprietorship",
  "Partnership / LLP",
  "Private Limited / Corporation",
  "Startup / SaaS",
  "E-Commerce / Retail",
  "Agency / Consulting Services",
  "Freelancer / Independent Creator",
  "Manufacturing / Wholesale",
  "Non-Profit / Organization",
  "Other",
] as const;

export const INDUSTRY_SERVICE_OPTIONS = [
  "Software & IT Services",
  "Consulting & Advisory",
  "E-Commerce & Retail",
  "Design & Marketing Agency",
  "Financial & Accounting Services",
  "Healthcare & Wellness",
  "Education & EdTech",
  "Logistics & Supply Chain",
  "Food, Beverage & Hospitality",
  "Real Estate & Construction",
  "Manufacturing & Hardware",
  "Media & Entertainment",
  "Other",
] as const;

export const COUNTRY_OPTIONS = [
  { name: "India", defaultCurrency: "INR" as const },
  { name: "United States", defaultCurrency: "USD" as const },
  { name: "United Kingdom", defaultCurrency: "GBP" as const },
  { name: "Singapore", defaultCurrency: "SGD" as const },
  { name: "Australia", defaultCurrency: "AUD" as const },
  { name: "Canada", defaultCurrency: "CAD" as const },
  { name: "Germany", defaultCurrency: "EUR" as const },
  { name: "France", defaultCurrency: "EUR" as const },
  { name: "United Arab Emirates", defaultCurrency: "USD" as const },
  { name: "Other", defaultCurrency: "USD" as const },
] as const;
