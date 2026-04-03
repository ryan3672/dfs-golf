import { useState, useEffect } from "react";
import { supabase } from "./supabase";

const COURSE_PAR = [4,5,4,3,4,3,5,4,4,5,4,5,4,3,4,4,3,4];
const SALARY_CAP = 30000;
const PICKS = 4;

const GOLFERS = [
  { name: "Griffin, Mike",   hcp: -2.8, salary: 10000, tee: "Red/White",        tee_time: "1:20 PM" },
  { name: "Kim, Mitch",      hcp: -1.1, salary: 9500,  tee: "Red/White",        tee_time: "1:30 PM" },
  { name: "Lina, Jason",     hcp: -0.7, salary: 9300,  tee: "Red/White",        tee_time: "1:00 PM" },
  { name: "Evans, Matthew",  hcp: -0.1, salary: 9100,  tee: "Men's White",      tee_time: "1:30 PM" },
  { name: "Williams, Ryan",  hcp:  2.4, salary: 8400,  tee: "Red/White",        tee_time: "1:00 PM" },
  { name: "Sloe, Rob",       hcp:  2.6, salary: 8300,  tee: "Men's White",      tee_time: "1:10 PM" },
  { name: "Arehart, Jerry",  hcp:  3.3, salary: 8100,  tee: "Men's White",      tee_time: "1:10 PM" },
  { name: "McFadden, Jerry", hcp:  4.1, salary: 7800,  tee: "Red/White",        tee_time: "1:30 PM" },
  { name: "Dennis, David",   hcp:  4.3, salary: 7700,  tee: "Men's White",      tee_time: "1:00 PM" },
  { name: "Gannaway, David", hcp:  5.0, salary: 7500,  tee: "Men's White",      tee_time: "1:30 PM" },
  { name: "Merritt, Joe",    hcp:  5.1, salary: 7400,  tee: "Men's White",      tee_time: "1:10 PM" },
  { name: "Hansen, Norman",  hcp:  5.8, salary: 7200,  tee: "Men's White",      tee_time: "1:20 PM" },
  { name: "Mudrock, John",   hcp:  6.4, salary: 7000,  tee: "Men's White",      tee_time: "1:20 PM" },
  { name: "Wilson, Bob",     hcp:  6.5, salary: 6900,  tee: "Men's Blue/White", tee_time: "1:00 PM" },
  { name: "Boyle, Charles",  hcp:  7.0, salary: 6700,  tee: "Men's Blue/White", tee_time: "1:20 PM" },
  { name: "Sullivan, Brian", hcp:  8.9, salary: 5000,  tee: "Men's Blue/White", tee_time: "1:10 PM" },
];

function calcPoints(scores) {
  let pts = 0;
  let bonuses = [];
  let parStreak = 0;
  let birdieStreak = 0;
  scores.forEach((s, i) => {
    const d = s - COURSE_PAR[i];
    pts += d <= -2 ? 4 : d === -1 ? 2 : d === 0 ? 1 : d === 1 ? 0 : -1;
    if (d === 0) { parStreak++; birdieStreak = 0; if (parStreak === 3) { pts += 1; bonuses.push("3-par streak +1"); parStreak = 0; } }
    else if (d === -1) { birdieStreak++; parStreak = 0; if (birdieStreak === 2) { pts += 2; bonuses.push("2-birdie streak +2"); birdieStreak = 0; } }
    else { parStreak = 0; birdieStreak = 0; }
  });
  return { pts, bonuses };
}

function holeClass(s, par) {
  const d = s - par;
  if (d <= -2) return { bg: "#9FE1CB", color: "#04342C" };
  if (d === -1) return { bg: "#E1F5EE", color: "#085041" };
  if (d === 0)  return { bg: "transparent", color: "inherit" };
  if (d === 1)  return { bg: "#FAEEDA", color: "#633806" };
  return { bg: "#FAECE7", color: "#712B13" };
}

export default function App() {
  const [view, setView] = useState("lineup");
  const [selected, setSelected] = useState([]);
  const [playerName, setPlayerName] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [lineups, setLineups] = useState([]);
  const [scores, setScores] = useState({});
  const [leaderboard, setLeaderboard] = useState([]);
  const [contestId, setContestId] = useState(null);
  const [golferIds, setGolferIds] = useState({});
  const [scoreInput, setScoreInput] = useState({});
  const [activeFilter, setActiveFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => { initContest(); }, []);

  async function initContest() {
    let { data: contests } = await supabase.from("contests").select("*").eq("status", "open").limit(1);
    let contest;
    if (!contests || contests.length === 0) {
      const { data } = await supabase.from("contests").insert({
        name: "Rivermont Round 12", course: "Rivermont Golf Club",
        date: "April 3, 2026", salary_cap: SALARY_CAP, picks_per_lineup: PICKS, status: "open"
      }).select();
      contest = data[0];
      for (const g of GOLFERS) {
        await supabase.from("golfers").insert({ contest_id: contest.id, name: g.name, handicap: g.hcp, salary: g.salary, tee: g.tee, tee_time: g.tee_time });
      }
    } else { contest = contests[0]; }
    setContestId(contest.id);
    const { data: gData } = await supabase.from("golfers").select("*").eq("contest_id", contest.id);
    const idMap = {};
    if (gData) gData.forEach(g => { idMap[g.name] = g.id; });
    setGolferIds(idMap);
    fetchLineups(contest.id);
    fetchScores(contest.id, idMap);
  }

  async function fetchLineups(cid) {
    const { data } = await supabase.from("lineups").select("*").eq("contest_id", cid || contestId);
    if (data) setLineups(data);
  }

  async function fetchScores(cid, idMap) {
    const { data } = await supabase.from("scores").select("*").eq("contest_id", cid || contestId);
    if (data && data.length > 0) {
      const s = {};
      const ids = idMap || golferIds;
      const nameById = Object.fromEntries(Object.entries(ids).map(([k,v]) => [v,k]));
      data.forEach(row => { s[nameById[row.golfer_id]] = row.hole_scores; });
      setScores(s);
      calcLeaderboard(data.length > 0 ? s : {});
    }
  }

  function calcLeaderboard(s) {
    const gpts = {};
    Object.entries(s).forEach(([name, sc]) => { gpts[name] = calcPoints(sc).pts; });
    const results = lineups.map(lu => {
      const picks = lu.golfer_ids.map(id => {
        const name = Object.entries(golferIds).find(([n,i]) => i === id)?.[0] || "";
        return { name, pts: gpts[name] || 0, salary: GOLFERS.find(g => g.name === name)?.salary || 0 };
      });
      return { ...lu, picks, total: picks.reduce((a,p) => a + p.pts, 0) };
    }).sort((a,b) => b.total - a.total);
    setLeaderboard(results);
  }

  useEffect(() => { if (Object.keys(scores).length > 0) calcLeaderboard(scores); }, [lineups, scores]);

  const total = selected.reduce((a,g) => a + g.salary, 0);
  const remaining = SALARY_CAP - total;

  function toggleGolfer(g) {
    if (selected.find(s => s.name === g.name)) { setSelected(selected.filter(s => s.name !== g.name)); return; }
    if (selected.length >= PICKS) return;
    if (total + g.salary > SALARY_CAP) return;
    setSelected([...selected, g]);
  }

  async function submitLineup() {
    if (!playerName || selected.length !== PICKS || total > SALARY_CAP) return;
    setLoading(true);
    const ids = selected.map(g => golferIds[g.name]);
    await supabase.from("lineups").insert({ contest_id: contestId, player_name: playerName, golfer_ids: ids, total_salary: total });
    setSubmitted(true);
    setLoading(false);
    fetchLineups(contestId);
  }

  async function submitScores() {
    setLoading(true);
    for (const [name, holeScores] of Object.entries(scoreInput)) {
      const gid = golferIds[name];
      if (!gid) continue;
      const parsed = holeScores.split(",").map(Number);
      if (parsed.length !== 18) continue;
      await supabase.from("scores").upsert({ contest_id: contestId, golfer_id: gid, hole_scores: parsed });
    }
    await fetchScores(contestId, golferIds);
    setMessage("Scores saved!");
    setLoading(false);
  }

  const filtered = GOLFERS.filter(g =>
    activeFilter === "all" ? true :
    activeFilter === "stud" ? g.salary >= 9000 :
    activeFilter === "mid" ? g.salary >= 7000 && g.salary < 9000 :
    g.salary < 7000
  );

  const s = { page: { padding: "16px", maxWidth: "900px", margin: "0 auto", fontFamily: "system-ui, sans-serif" }, nav: { display: "flex", gap: "8px", marginBottom: "16px", flexWrap: "wrap" }, navBtn: (active) => ({ padding: "8px 18px", borderRadius: "20px", border: "1px solid #ccc", background: active ? "#111" : "transparent", color: active ? "#fff" : "#555", fontWeight: 500, cursor: "pointer", fontSize: "14px" }), card: { background: "#fff", border: "1px solid #e5e5e5", borderRadius: "12px", padding: "16px", marginBottom: "12px" }, title: { fontSize: "18px", fontWeight: 600, marginBottom: "4px" }, sub: { fontSize: "13px", color: "#888", marginBottom: "16px" }, btn: (color) => ({ background: color||"#111", color: "#fff", border: "none", padding: "10px 20px", borderRadius: "8px", fontWeight: 500, cursor: "pointer", fontSize: "14px", width: "100%", marginTop: "8px" }), input: { width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #ddd", fontSize: "14px", marginBottom: "8px", boxSizing: "border-box" }, golferRow: (sel, disabled) => ({ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 12px", borderRadius: "10px", border: sel ? "2px solid #1D9E75" : "1px solid #e5e5e5", background: sel ? "#E1F5EE" : "#fff", opacity: disabled ? 0.4 : 1, cursor: disabled ? "not-allowed" : "pointer", marginBottom: "8px" }), badge: (color, bg) => ({ background: bg||"#f0f0f0", color: color||"#333", padding: "3px 10px", borderRadius: "20px", fontSize: "12px", fontWeight: 500 }), slot: (filled) => ({ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px", borderRadius: "8px", border: filled ? "1px solid #1D9E75" : "1px dashed #ccc", background: filled ? "#E1F5EE" : "#fafafa", marginBottom: "8px", minHeight: "48px" }), capBar: { background: "#f0f0f0", borderRadius: "20px", height: "8px", overflow: "hidden", margin: "8px 0" } };

  return (
    <div style={s.page}>
      <div style={s.nav}>
        <button style={s.navBtn(view==="lineup")} onClick={() => setView("lineup")}>Build Lineup</button>
        <button style={s.navBtn(view==="leaderboard")} onClick={() => { setView("leaderboard"); fetchLineups(contestId); }}>Leaderboard</button>
        <button style={s.navBtn(view==="admin")} onClick={() => setView("admin")}>Admin — Enter Scores</button>
      </div>

      {view === "lineup" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 280px", gap: "12px" }}>
          <div>
            <div style={s.card}>
              <div style={s.title}>Rivermont Golf Club — Round 12</div>
              <div style={s.sub}>Friday/Saturday Points Game · April 3 · Pick 4 golfers · $30,000 cap</div>
              <div style={{ display: "flex", gap: "8px", marginBottom: "12px", flexWrap: "wrap" }}>
                {["all","stud","mid","value"].map(f => (
                  <button key={f} style={s.navBtn(activeFilter===f)} onClick={() => setActiveFilter(f)}>
                    {f==="all"?"All":f==="stud"?"Studs ($9k+)":f==="mid"?"Mid ($7-9k)":"Values (<$7k)"}
                  </button>
                ))}
              </div>
              {filtered.map(g => {
                const isSel = !!selected.find(x => x.name === g.name);
                const wouldBust = !isSel && total + g.salary > SALARY_CAP;
                const isFull = !isSel && selected.length >= PICKS;
                const disabled = wouldBust || isFull;
                return (
                  <div key={g.name} style={s.golferRow(isSel, disabled)} onClick={() => !disabled && toggleGolfer(g)}>
                    <div>
                      <div style={{ fontWeight: 500, fontSize: "14px" }}>{g.name}</div>
                      <div style={{ fontSize: "12px", color: "#888" }}>Index {g.hcp < 0 ? `+${Math.abs(g.hcp)}` : g.hcp} · {g.tee_time}</div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span style={s.badge(g.salary>=9000?"#27500A":g.salary>=7000?"#0C447C":"#712B13", g.salary>=9000?"#EAF3DE":g.salary>=7000?"#E6F1FB":"#FAECE7")}>${g.salary.toLocaleString()}</span>
                      <span style={{ fontSize: "18px", color: isSel ? "#1D9E75" : "#ccc" }}>{isSel ? "✓" : "+"}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            {submitted ? (
              <div style={{ ...s.card, background: "#EAF3DE", border: "1px solid #5DCAA5", textAlign: "center" }}>
                <div style={{ fontSize: "20px", marginBottom: "8px" }}>Lineup submitted!</div>
                <div style={{ fontSize: "14px", color: "#0F6E56" }}>{playerName}'s picks submitted successfully. Good luck!</div>
              </div>
            ) : (
              <div style={s.card}>
                <div style={{ fontWeight: 500, marginBottom: "12px" }}>Your lineup</div>
                <input style={s.input} placeholder="Your name" value={playerName} onChange={e => setPlayerName(e.target.value)} />
                {[0,1,2,3].map(i => {
                  const g = selected[i];
                  return (
                    <div key={i} style={s.slot(!!g)}>
                      <div style={{ fontSize: "13px" }}>
                        {g ? <><div style={{ fontWeight: 500 }}>{g.name}</div><div style={{ color: "#888", fontSize: "12px" }}>${g.salary.toLocaleString()}</div></> : <span style={{ color: "#aaa", fontStyle: "italic" }}>Pick {i+1}</span>}
                      </div>
                      {g && <button onClick={() => toggleGolfer(g)} style={{ background: "none", border: "none", fontSize: "18px", cursor: "pointer", color: "#ccc" }}>×</button>}
                    </div>
                  );
                })}
                <div style={{ fontSize: "13px", color: "#888", display: "flex", justifyContent: "space-between", marginTop: "8px" }}>
                  <span>Salary used</span><span>${total.toLocaleString()} / $30,000</span>
                </div>
                <div style={s.capBar}>
                  <div style={{ height: "8px", borderRadius: "20px", width: `${Math.min(total/SALARY_CAP*100,100)}%`, background: total > SALARY_CAP ? "#E24B4A" : total/SALARY_CAP > 0.88 ? "#BA7517" : "#1D9E75", transition: "width 0.2s" }} />
                </div>
                <div style={{ fontSize: "13px", color: remaining < 0 ? "#E24B4A" : "#3B6D11", marginBottom: "8px" }}>
                  {remaining >= 0 ? `$${remaining.toLocaleString()} remaining` : `Over cap by $${Math.abs(remaining).toLocaleString()}`}
                </div>
                <button style={s.btn(selected.length===PICKS && total<=SALARY_CAP && playerName ? "#111" : "#ccc")}
                  disabled={selected.length!==PICKS || total>SALARY_CAP || !playerName || loading}
                  onClick={submitLineup}>
                  {loading ? "Submitting..." : "Submit lineup"}
                </button>
              </div>
            )}

            <div style={s.card}>
              <div style={{ fontWeight: 500, marginBottom: "8px", fontSize: "13px" }}>Scoring system</div>
              {[["Eagle","4 pts"],["Birdie","2 pts"],["Par","1 pt"],["Bogey","0 pts"],["Double+","-1 pt"],["3 pars in a row","+1 bonus"],["2 birdies in a row","+2 bonus"]].map(([k,v]) => (
                <div key={k} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", padding: "4px 0", borderBottom: "1px solid #f0f0f0" }}>
                  <span style={{ color: "#555" }}>{k}</span><span style={{ fontWeight: 500 }}>{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {view === "leaderboard" && (
        <div style={s.card}>
          <div style={s.title}>Leaderboard</div>
          <div style={s.sub}>Rivermont GC · Round 12 · April 3</div>
          {leaderboard.length === 0 ? (
            <div style={{ textAlign: "center", padding: "2rem", color: "#888" }}>No lineups submitted yet.</div>
          ) : leaderboard.map((lu, i) => (
            <div key={lu.id} style={{ ...s.card, background: i===0?"#EAF3DE":"#fff", border: i===0?"1px solid #5DCAA5":"1px solid #e5e5e5" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <span style={{ width: "28px", height: "28px", borderRadius: "50%", background: i===0?"#FAC775":i===1?"#D3D1C7":i===2?"#F5C4B3":"#f0f0f0", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 600, fontSize: "13px" }}>{i+1}</span>
                  <span style={{ fontWeight: 600, fontSize: "16px" }}>{lu.player_name}</span>
                </div>
                <span style={s.badge(i===0?"#27500A":"#0C447C", i===0?"#EAF3DE":"#E6F1FB")}>{lu.total} pts</span>
              </div>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {lu.picks && lu.picks.map(p => (
                  <span key={p.name} style={s.badge()}>{p.name.split(",")[0]} {p.pts ? `· ${p.pts}pts` : ""}</span>
                ))}
              </div>
              <div style={{ fontSize: "12px", color: "#888", marginTop: "6px" }}>Salary: ${lu.total_salary?.toLocaleString()}</div>
            </div>
          ))}
        </div>
      )}

      {view === "admin" && (
        <div style={s.card}>
          <div style={s.title}>Admin — Enter Scores</div>
          <div style={s.sub}>Enter each golfer's 18 hole scores separated by commas (e.g. 4,5,3,4...)</div>
          {message && <div style={{ background: "#EAF3DE", color: "#085041", padding: "10px", borderRadius: "8px", marginBottom: "12px" }}>{message}</div>}
          {GOLFERS.map(g => (
            <div key={g.name} style={{ marginBottom: "12px" }}>
              <div style={{ fontSize: "14px", fontWeight: 500, marginBottom: "4px" }}>{g.name}</div>
              <input style={s.input} placeholder="4,5,3,4,4,3,5,4,4,5,4,5,4,3,4,4,3,4"
                value={scoreInput[g.name] || ""}
                onChange={e => setScoreInput({ ...scoreInput, [g.name]: e.target.value })} />
            </div>
          ))}
          <button style={s.btn()} onClick={submitScores} disabled={loading}>
            {loading ? "Saving..." : "Save all scores + calculate leaderboard"}
          </button>
        </div>
      )}
    </div>
  );
}