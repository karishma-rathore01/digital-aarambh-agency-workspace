// Editorial planning dates, not payroll holidays. Keep dates as ISO civil dates (India).
// Review annually against the next published calendars instead of extrapolating lunar dates.
export const festivalSources = [
  { name: "IIRS / ISRO holiday calendar", href: "https://www.iirs.gov.in/holidaycalender" },
  {
    name: "Kerala GAD 2026 holiday calendar",
    href: "https://gad.kerala.gov.in/sites/default/files/inline-files/public-holidays-2026_0.pdf",
  },
  {
    name: "Incredible India · Chhattisgarh Foundation Day",
    href: "https://www.incredibleindia.gov.in/en/festivals-and-events/chhattisgarh/chhattisgarh-foundation-day",
  },
  {
    name: "Chhattisgarh GAD 2026 holiday calendar",
    href: "https://gad.cg.gov.in/ias/Reports/Calender.aspx",
  },
  {
    name: "Chhattisgarh High Court 2027 calendar",
    href: "https://highcourt.cg.gov.in/noti/view_file_noti.php?token=MzgxNzd8MTc5NDkyMjQ3OA%3D%3D.edd07800831c84c6f4bfabac3894fca32f9dace4827a2a1606b2580adef5e309",
  },
  {
    name: "Survey of India 2027 calendar",
    href: "https://surveyofindia.gov.in/UserFiles/files/List%20of%20Holidays-2027.pdf",
  },
  {
    name: "Chhattisgarh 2027 holiday notification summary",
    href: "https://chhattisgarhiyasablebadhiya.com/archives/16254",
  },
  { name: "Raipur festival dates 2026", href: "https://tadhpatra.com/en/festivals/2026/raipur/" },
  { name: "Raipur festival dates 2027", href: "https://heykundli.com/festivals/2027/raipur" },
  { name: "Pola 2027 calendar", href: "https://udaya.app/festival/pola/" },
] as const;

export type Festival = {
  date: string;
  name: string;
  region: "India" | "Chhattisgarh";
  note: string | null;
};

const moonSighting = "Tentative · subject to local moon sighting";
const localDate = "Confirm the local observance date before publishing";
type Entry = readonly [
  monthDay: string,
  name: string,
  region?: "Chhattisgarh" | "India",
  note?: string,
];

const fixed: readonly Entry[] = [
  ["01-01", "New Year's Day"],
  ["01-26", "Republic Day"],
  ["04-14", "Ambedkar Jayanti"],
  ["08-09", "World Indigenous Peoples' Day", "Chhattisgarh"],
  ["08-15", "Independence Day"],
  ["10-02", "Gandhi Jayanti"],
  ["11-01", "Chhattisgarh Foundation Day", "Chhattisgarh"],
  ["12-18", "Guru Ghasidas Jayanti", "Chhattisgarh"],
  ["12-25", "Christmas"],
];

const dated: Record<string, readonly Entry[]> = {
  "2026": [
    ["01-03", "Chherchhera", "Chhattisgarh"],
    ["02-15", "Maha Shivratri"],
    ["03-04", "Holi"],
    ["03-15", "Bhakt Mata Karma Jayanti", "Chhattisgarh"],
    ["03-21", "Eid al-Fitr", "India", moonSighting],
    ["03-26", "Ram Navami"],
    ["03-31", "Mahavir Jayanti"],
    ["04-03", "Good Friday"],
    ["05-01", "Buddha Purnima"],
    ["05-28", "Eid al-Adha (Bakrid)", "India", moonSighting],
    ["08-12", "Hareli", "Chhattisgarh"],
    ["08-26", "Onam (Thiruvonam)"],
    ["08-28", "Raksha Bandhan"],
    ["09-04", "Janmashtami"],
    ["09-10", "Pola", "Chhattisgarh"],
    ["09-14", "Hartalika Teej", "Chhattisgarh"],
    ["09-14", "Ganesh Chaturthi"],
    ["09-17", "Vishwakarma Jayanti", "Chhattisgarh"],
    ["10-11", "Sharad Navratri begins"],
    ["10-20", "Dussehra", "India", localDate],
    ["10-29", "Karwa Chauth"],
    ["11-06", "Dhanteras"],
    ["11-08", "Diwali"],
    ["11-09", "Govardhan Puja"],
    ["11-11", "Bhai Dooj"],
    ["11-15", "Chhath Puja"],
    ["11-24", "Guru Nanak Jayanti"],
  ],
  "2027": [
    ["01-14", "Makar Sankranti / Magh Bihu"],
    ["01-15", "Pongal"],
    ["01-22", "Chherchhera", "Chhattisgarh"],
    ["02-11", "Basant Panchami"],
    ["03-06", "Maha Shivratri"],
    ["03-10", "Eid al-Fitr", "India", moonSighting],
    ["03-22", "Holika Dahan", "India", localDate],
    ["03-23", "Holi", "India", localDate],
    ["03-26", "Good Friday"],
    ["03-28", "Easter Sunday"],
    ["04-02", "Bhakt Mata Karma Jayanti", "Chhattisgarh"],
    ["04-07", "Ugadi / Gudi Padwa / Chaitra Navratri"],
    ["04-14", "Baisakhi / Vishu"],
    ["04-15", "Ram Navami"],
    ["04-19", "Mahavir Jayanti"],
    ["05-17", "Eid al-Adha (Bakrid)", "India", moonSighting],
    ["05-20", "Buddha Purnima"],
    ["06-18", "Kabir Jayanti", "Chhattisgarh"],
    ["07-05", "Rath Yatra"],
    ["08-02", "Hareli", "Chhattisgarh"],
    ["08-17", "Raksha Bandhan"],
    ["08-25", "Janmashtami"],
    ["08-31", "Pola", "Chhattisgarh"],
    ["09-03", "Hartalika Teej", "Chhattisgarh"],
    ["09-04", "Ganesh Chaturthi"],
    ["09-12", "Onam (Thiruvonam)"],
    ["09-30", "Sharad Navratri begins"],
    ["10-07", "Durga Ashtami"],
    ["10-09", "Dussehra", "India", localDate],
    ["10-18", "Karwa Chauth"],
    ["10-27", "Dhanteras"],
    ["10-29", "Diwali"],
    ["10-30", "Govardhan Puja"],
    ["10-31", "Bhai Dooj"],
    ["11-04", "Chhath Puja"],
    ["11-14", "Guru Nanak Jayanti"],
  ],
};

export function festivalsForMonth(month: string): Festival[] {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) return [];
  const year = month.slice(0, 4);
  return [...fixed, ...(dated[year] ?? [])]
    .map(([monthDay, name, region = "India", note]) => ({
      date: `${year}-${monthDay}`,
      name,
      region,
      note: note ?? null,
    }))
    .filter(({ date }) => date.startsWith(`${month}-`))
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}
