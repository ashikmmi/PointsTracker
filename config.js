// ---- Settings you may change ------------------------------------------------
// 1) Apps Script: Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone)
// 2) Copy the "Web app URL" (ends with /exec) and paste it between the quotes below.
const API_URL = "https://script.google.com/macros/s/AKfycbzMpz0g1S08_YPXba4BFz-uLyPW7VN4qUzOXylGpNDSXEVEJR-dT_QOlNz1IIiUiPSF/exec";
// Country code used to build WhatsApp numbers from local numbers (966 = Saudi Arabia)
const COUNTRY_CODE = "966";
// Closing remark added to every WhatsApp balance message (sent exactly as written here)
const WA_REMARK = "உங்களுடைய சந்தாக்கள் மற்றும் நன்கொடைகளை தாராளமாக தொடர்ந்து வழங்கி நிர்வாகம் சிரமமின்றி நடைபெற உதவி செய்யுங்கள். ஜஸாக்கல்லாஹு ஹைரா";
// -----------------------------------------------------------------------------

async function api(action, payload) {
  if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(API_URL)) {
    throw new Error("Setup needed: paste the Apps Script Web app URL (ending /exec) into config.js");
  }
  let res;
  try {
    res = await fetch(API_URL, {
      method: "POST",
      // text/plain avoids a CORS preflight, which Apps Script cannot answer
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(Object.assign({ action: action }, payload || {})),
    });
  } catch (e) {
    throw new Error("Cannot reach the server. Check your internet and that the Web app is deployed with access = Anyone.");
  }
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(
      "The Web app URL did not return data. Check: deployed as Web app, 'Who has access' = Anyone, " +
      "URL ends with /exec, and after editing Code.gs use Deploy > Manage deployments > New version."
    );
  }
}

const fmt = (n) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
