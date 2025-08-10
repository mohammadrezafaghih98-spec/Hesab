
const { useEffect, useMemo, useState } = React;

// ---- helpers ----
function uid(prefix = "id") {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}
const LS_KEYS = {
  accounts: "pf_accounts",
  categories: "pf_categories",
  transactions: "pf_transactions",
  budgets: "pf_budgets",
  settings: "pf_settings",
};
function loadLS(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
function saveLS(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}
function monthKey(dateStr) {
  const d = new Date(dateStr);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function formatCurrency(amount, currency) {
  try {
    return `${new Intl.NumberFormat('en-US').format(amount)} ${currency}`;
  } catch {
    return `${amount.toLocaleString('en-US')} ${currency}`;
  }
}
function formatNumber(n) {
  return Number(n).toLocaleString('en-US');
}

// ---- app ----
function App() {
  const [accounts, setAccounts] = useState(loadLS(LS_KEYS.accounts, [
    { id: "acc_cash", name: "Cash" },
    { id: "acc_card", name: "Card" },
  ]));
  const [categories, setCategories] = useState(loadLS(LS_KEYS.categories, [
    { id: "cat_food", name: "Food" },
    { id: "cat_groceries", name: "Groceries", parentId: "cat_food" },
    { id: "cat_restaurant", name: "Restaurant", parentId: "cat_food" },
    { id: "cat_income", name: "Income" },
    { id: "cat_salary", name: "Salary", parentId: "cat_income" },
  ]));
  const [transactions, setTransactions] = useState(loadLS(LS_KEYS.transactions, []));
  const [budgets, setBudgets] = useState(loadLS(LS_KEYS.budgets, []));
  const [settings, setSettings] = useState(loadLS(LS_KEYS.settings, { currency: "Toman", theme: "light" }));

  useEffect(() => saveLS(LS_KEYS.accounts, accounts), [accounts]);
  useEffect(() => saveLS(LS_KEYS.categories, categories), [categories]);
  useEffect(() => saveLS(LS_KEYS.transactions, transactions), [transactions]);
  useEffect(() => saveLS(LS_KEYS.budgets, budgets), [budgets]);
  useEffect(() => saveLS(LS_KEYS.settings, settings), [settings]);

  useEffect(() => {
    if (settings.theme === "dark") document.documentElement.classList.add("dark");
    else document.documentElement.classList.remove("dark");
  }, [settings.theme]);

  const [tab, setTab] = useState("tx");
  const [filterMonth, setFilterMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [search, setSearch] = useState("");

  const byId = {
    account: Object.fromEntries(accounts.map(a => [a.id, a])),
    category: Object.fromEntries(categories.map(c => [c.id, c])),
  };

  const filteredTx = useMemo(() => {
    return transactions.filter(tx => monthKey(tx.date) === filterMonth && (
      !search || (tx.note?.toLowerCase().includes(search.toLowerCase()) || byId.category[tx.categoryId]?.name.toLowerCase().includes(search.toLowerCase()))
    ));
  }, [transactions, filterMonth, search]);

  const totals = useMemo(() => {
    let income = 0, expense = 0;
    for (const tx of filteredTx) {
      if (tx.type === "income") income += tx.amount; else expense += tx.amount;
    }
    return { income, expense, net: income - expense };
  }, [filteredTx]);

  const monthSpendByCat = useMemo(() => {
    const map = {};
    for (const tx of filteredTx) {
      if (tx.type === "expense") map[tx.categoryId] = (map[tx.categoryId] || 0) + tx.amount;
    }
    return map;
  }, [filteredTx]);

  function addTransaction(tx) { setTransactions(prev => [{ id: uid("tx"), ...tx }, ...prev]); }
  function deleteTransaction(id) { setTransactions(prev => prev.filter(t => t.id !== id)); }
  function addAccount(name) { setAccounts(prev => [...prev, { id: uid("acc"), name }]); }
  function addCategory(name, parentId, color) { setCategories(prev => [...prev, { id: uid("cat"), name, parentId: parentId || null, color }]); }
  function addBudget(categoryId, monthlyLimit) { setBudgets(prev => [...prev, { id: uid("bud"), categoryId, monthlyLimit }]); }
  function removeBudget(id) { setBudgets(prev => prev.filter(b => b.id !== id)); }

  function exportCSV() {
    const header = ["id","type","amount","date","account","category","note"]; 
    const rows = transactions.map(tx => [
      tx.id,
      tx.type,
      tx.amount,
      tx.date,
      byId.account[tx.accountId]?.name || tx.accountId,
      byId.category[tx.categoryId]?.name || tx.categoryId,
      (tx.note||"").replace(/\\n/g, " ")
    ]);
    const csv = [header.join(","), ...rows.map(r => r.map(v => `${String(v).includes(',')?`"${String(v).replaceAll('"','""')}"`:v}`).join(","))].join("\\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `transactions_${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function categoryPath(catId) {
    const parts = [];
    let cur = byId.category[catId];
    while (cur) {
      parts.unshift(cur.name);
      cur = cur.parentId ? byId.category[cur.parentId] : undefined;
    }
    return parts.join(" › ");
  }
  function categoryPath2(list, catId) {
    const b = Object.fromEntries(list.map(c => [c.id, c]));
    const parts = [];
    let cur = b[catId];
    while (cur) {
      parts.unshift(cur.name);
      cur = cur.parentId ? b[cur.parentId] : undefined;
    }
    return parts.join(" › ");
  }

  const Stat = ({ label, value }) => (
    <div className="flex-1 rounded-2xl p-4 shadow-sm bg-white/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
      <div className="text-sm text-zinc-500 dark:text-zinc-400">{label}</div>
      <div className="text-2xl font-semibold mt-1">{value}</div>
    </div>
  );

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50">
      <div className="max-w-6xl mx-auto p-4 sm:p-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Personal Finance — Android PWA</h1>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setTab('tx')} className={`px-3 py-1.5 rounded-full text-sm border ${tab==='tx'? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'bg-white/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800'}`}>Transactions</button>
            <button onClick={() => setTab('cats')} className={`px-3 py-1.5 rounded-full text-sm border ${tab==='cats'? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'bg-white/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800'}`}>Categories & Budgets</button>
            <button onClick={() => setTab('reports')} className={`px-3 py-1.5 rounded-full text-sm border ${tab==='reports'? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'bg-white/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800'}`}>Reports</button>
            <button onClick={() => setTab('settings')} className={`px-3 py-1.5 rounded-full text-sm border ${tab==='settings'? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900' : 'bg-white/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800'}`}>Settings</button>
          </div>
        </header>

        <section className="grid sm:grid-cols-3 gap-3 mb-4">
          <Stat label="Income (this month)" value={formatCurrency(totals.income, settings.currency)} />
          <Stat label="Expense (this month)" value={formatCurrency(totals.expense, settings.currency)} />
          <Stat label="Net (this month)" value={formatCurrency(totals.net, settings.currency)} />
        </section>

        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm">Month</label>
            <input type="month" className="px-3 py-2 rounded-xl border bg-white/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800" value={filterMonth} onChange={e => setFilterMonth(e.target.value)} />
            <input placeholder="Search note/category…" className="px-3 py-2 rounded-xl border bg-white/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 flex-1 min-w-[200px]" value={search} onChange={e => setSearch(e.target.value)} />
            <button onClick={exportCSV} className="px-3 py-2 rounded-xl border bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800">Export CSV</button>
          </div>

          {tab === "tx" && (
            <TransactionsSection
              accounts={accounts}
              categories={categories}
              addTransaction={addTransaction}
              deleteTransaction={deleteTransaction}
              byId={byId}
              currency={settings.currency}
              filterMonth={filterMonth}
              transactions={transactions}
            />
          )}

          {tab === "cats" && (
            <CategoriesBudgetsSection
              categories={categories}
              addCategory={addCategory}
              budgets={budgets}
              addBudget={addBudget}
              removeBudget={removeBudget}
              monthSpendByCat={monthSpendByCat}
              currency={settings.currency}
            />
          )}

          {tab === "reports" && (
            <ReportsSection
              categories={categories}
              transactions={transactions}
              filterMonth={filterMonth}
              currency={settings.currency}
            />
          )}

          {tab === "settings" && (
            <SettingsSection
              settings={settings}
              setSettings={setSettings}
              accounts={accounts}
              addAccount={addAccount}
            />
          )}
        </div>
      </div>
    </div>
  );
}

// Transactions section
function TransactionsSection({ accounts, categories, addTransaction, deleteTransaction, byId, currency, filterMonth, transactions }) {
  const [form, setForm] = useState({ type: 'expense', amount: '', date: new Date().toISOString().slice(0,10), accountId: accounts[0]?.id || '', categoryId: categories[0]?.id || '', note: '' });

  function submit(e) {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!amount || !form.categoryId || !form.accountId) return;
    addTransaction({ type: form.type, amount, date: form.date, accountId: form.accountId, categoryId: form.categoryId, note: form.note });
    setForm(f => ({ ...f, amount: '', note: '' }));
  }

  const filteredTx = useMemo(() => {
    return transactions.filter(tx => monthKey(tx.date) === filterMonth);
  }, [transactions, filterMonth]);

  return (
    <div className="grid md:grid-cols-[380px_1fr] gap-4">
      <div className="rounded-2xl p-4 shadow-sm bg-white/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
        <h2 className="font-semibold mb-3">New Transaction</h2>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <div className="flex gap-3">
            <label className={`px-3 py-2 rounded-xl border cursor-pointer ${form.type==='expense'?'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900':''}`}> 
              <input type="radio" className="hidden" checked={form.type==='expense'} onChange={() => setForm(f => ({...f, type: 'expense'}))} /> Expense
            </label>
            <label className={`px-3 py-2 rounded-xl border cursor-pointer ${form.type==='income'?'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900':''}`}> 
              <input type="radio" className="hidden" checked={form.type==='income'} onChange={() => setForm(f => ({...f, type: 'income'}))} /> Income
            </label>
          </div>
          <input type="number" placeholder="Amount" value={form.amount} onChange={e => setForm(f => ({...f, amount: e.target.value}))} className="px-3 py-2 rounded-xl border bg-white/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"/>
          <input type="date" value={form.date} onChange={e => setForm(f => ({...f, date: e.target.value}))} className="px-3 py-2 rounded-xl border bg-white/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"/>
          <select value={form.accountId} onChange={e => setForm(f => ({...f, accountId: e.target.value}))} className="px-3 py-2 rounded-xl border bg-white/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800">
            {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <select value={form.categoryId} onChange={e => setForm(f => ({...f, categoryId: e.target.value}))} className="px-3 py-2 rounded-xl border bg-white/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800">
            {categories.map(c => <option key={c.id} value={c.id}>{c.parentId ? `• ${c.name}` : c.name}</option>)}
          </select>
          <input placeholder="Note (optional)" value={form.note} onChange={e => setForm(f => ({...f, note: e.target.value}))} className="px-3 py-2 rounded-xl border bg-white/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"/>
          <button type="submit" className="px-3 py-2 rounded-xl border bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">Add</button>
        </form>
      </div>

      <div className="rounded-2xl p-4 shadow-sm bg-white/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-auto">
        <h2 className="font-semibold mb-3">Transactions</h2>
        <table className="min-w-full text-sm">
          <thead className="text-left text-zinc-500">
            <tr>
              <th className="py-2 pr-3">Date</th>
              <th className="py-2 pr-3">Type</th>
              <th className="py-2 pr-3">Category</th>
              <th className="py-2 pr-3">Account</th>
              <th className="py-2 pr-3">Amount</th>
              <th className="py-2 pr-3">Note</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filteredTx.map(tx => (
              <tr key={tx.id} className="border-t border-zinc-200 dark:border-zinc-800">
                <td className="py-2 pr-3 whitespace-nowrap">{tx.date}</td>
                <td className="py-2 pr-3">{tx.type}</td>
                <td className="py-2 pr-3">{(categories.find(c=>c.id===tx.categoryId)?.name)||tx.categoryId}</td>
                <td className="py-2 pr-3">{(byId.account[tx.accountId]?.name) || tx.accountId}</td>
                <td className="py-2 pr-3">{tx.type==='expense' ? '-' : '+'}{Number(tx.amount).toLocaleString('en-US')} {settings.currency}</td>
                <td className="py-2 pr-3">{tx.note}</td>
                <td className="py-2 pr-0 text-right">
                  <button className="text-red-500 hover:underline" onClick={() => deleteTransaction(tx.id)}>Delete</button>
                </td>
              </tr>
            ))}
            {filteredTx.length === 0 && (
              <tr><td className="py-6 text-zinc-500" colSpan={7}>No transactions this month.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Categories & Budgets
function CategoriesBudgetsSection({ categories, addCategory, budgets, addBudget, removeBudget, monthSpendByCat, currency }) {
  const [name, setName] = React.useState("");
  const [parentId, setParentId] = React.useState("");
  const [color, setColor] = React.useState("#7c3aed");
  const [budgetCat, setBudgetCat] = React.useState("");
  const [budgetAmt, setBudgetAmt] = React.useState("");

  return (
    <div className="grid md:grid-cols-[380px_1fr] gap-4">
      <div className="rounded-2xl p-4 shadow-sm bg-white/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
        <h2 className="font-semibold mb-3">New Category</h2>
        <div className="flex flex-col gap-3">
          <input placeholder="Name" value={name} onChange={e => setName(e.target.value)} className="px-3 py-2 rounded-xl border bg-white/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"/>
          <select value={parentId} onChange={e => setParentId(e.target.value)} className="px-3 py-2 rounded-xl border bg-white/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800">
            <option value="">No parent</option>
            {categories.filter(c => !c.parentId).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <div className="flex items-center gap-2">
            <label className="text-sm">Color</label>
            <input type="color" value={color} onChange={e => setColor(e.target.value)} />
          </div>
          <button onClick={() => { if (!name.trim()) return; addCategory(name.trim(), parentId || null, color); setName(""); setParentId(""); }} className="px-3 py-2 rounded-xl border bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">Add Category</button>
        </div>

        <h2 className="font-semibold mt-8 mb-3">New Budget</h2>
        <div className="flex flex-col gap-3">
          <select value={budgetCat} onChange={e => setBudgetCat(e.target.value)} className="px-3 py-2 rounded-xl border bg-white/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800">
            <option value="">Select category</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.parentId ? `• ${c.name}` : c.name}</option>)}
          </select>
          <input type="number" placeholder={`Monthly limit (${currency})`} value={budgetAmt} onChange={e => setBudgetAmt(e.target.value)} className="px-3 py-2 rounded-xl border bg-white/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"/>
          <button onClick={() => { const amt = Number(budgetAmt); if(!budgetCat || !amt) return; addBudget(budgetCat, amt); setBudgetCat(""); setBudgetAmt(""); }} className="px-3 py-2 rounded-xl border bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">Add Budget</button>
        </div>
      </div>

      <div className="rounded-2xl p-4 shadow-sm bg-white/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
        <h2 className="font-semibold mb-3">Categories</h2>
        <div className="grid md:grid-cols-2 gap-3">
          {categories.map(c => (
            <div key={c.id} className="rounded-xl p-3 border bg-white/60 dark:bg-zinc-950/40 border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center justify-between">
                <div className="font-medium">
                  <span className="inline-block w-3 h-3 rounded-full mr-2 align-middle" style={{ backgroundColor: c.color || '#a1a1aa' }} />
                  {c.name}{c.parentId ? "" : ""}
                </div>
              </div>
            </div>
          ))}
        </div>

        <h2 className="font-semibold mt-8 mb-3">Budgets (monthly)</h2>
        <div className="flex flex-col gap-3">
          {budgets.length === 0 && <div className="text-zinc-500">No budgets defined.</div>}
          {budgets.map(b => {
            const spent = monthSpendByCat[b.categoryId] || 0;
            const pct = Math.min(100, Math.round((spent / b.monthlyLimit) * 100));
            const over = spent > b.monthlyLimit;
            const catName = (categories.find(c=>c.id===b.categoryId)?.name) || b.categoryId;
            return (
              <div key={b.id} className="rounded-xl p-3 border bg-white/60 dark:bg-zinc-950/40 border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center justify-between mb-2">
                  <div className="font-medium">{catName}</div>
                  <button onClick={() => removeBudget(b.id)} className="text-red-500 text-sm hover:underline">Remove</button>
                </div>
                <div className="text-sm text-zinc-500 mb-1">{formatNumber(spent)} / {formatNumber(b.monthlyLimit)} Toman</div>
                <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div className={`h-full ${over ? 'bg-red-500' : 'bg-emerald-500'}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// Reports
function ReportsSection({ categories, transactions, filterMonth, currency }) {
  const thisMonth = React.useMemo(() => transactions.filter(t => monthKey(t.date) === filterMonth), [transactions, filterMonth]);
  const byCat = React.useMemo(() => {
    const map = {};
    for (const t of thisMonth) {
      const key = t.categoryId;
      if (!map[key]) map[key] = { income: 0, expense: 0 };
      map[key][t.type] += t.amount;
    }
    return map;
  }, [thisMonth]);

  const rows = Object.entries(byCat).map(([catId, v]) => ({
    cat: (categories.find(c=>c.id===catId)?.name)||catId,
    income: v.income,
    expense: v.expense,
    net: v.income - v.expense,
  })).sort((a,b)=> Math.abs(b.net) - Math.abs(a.net));

  const totals = rows.reduce((acc, r) => ({ income: acc.income + r.income, expense: acc.expense + r.expense, net: acc.net + r.net }), { income: 0, expense: 0, net: 0 });

  return (
    <div className="rounded-2xl p-4 shadow-sm bg-white/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-auto">
      <h2 className="font-semibold mb-3">Monthly Report</h2>
      <table className="min-w-full text-sm">
        <thead className="text-left text-zinc-500">
          <tr>
            <th className="py-2 pr-3">Category</th>
            <th className="py-2 pr-3">Income</th>
            <th className="py-2 pr-3">Expense</th>
            <th className="py-2 pr-3">Net</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-zinc-200 dark:border-zinc-800">
              <td className="py-2 pr-3">{r.cat}</td>
              <td className="py-2 pr-3">{formatNumber(r.income)} {currency}</td>
              <td className="py-2 pr-3">{formatNumber(r.expense)} {currency}</td>
              <td className="py-2 pr-3">{formatNumber(r.net)} {currency}</td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td className="py-6 text-zinc-500" colSpan={4}>No data this month.</td></tr>}
        </tbody>
        {rows.length > 0 && (
          <tfoot>
            <tr className="border-t border-zinc-200 dark:border-zinc-800 font-medium">
              <td className="py-2 pr-3">Total</td>
              <td className="py-2 pr-3">{formatNumber(totals.income)} {currency}</td>
              <td className="py-2 pr-3">{formatNumber(totals.expense)} {currency}</td>
              <td className="py-2 pr-3">{formatNumber(totals.net)} {currency}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

// Settings
function SettingsSection({ settings, setSettings, accounts, addAccount }) {
  const [accName, setAccName] = useState("");

  return (
    <div className="grid md:grid-cols-2 gap-4">
      <div className="rounded-2xl p-4 shadow-sm bg-white/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
        <h2 className="font-semibold mb-3">Appearance & Locale</h2>
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm text-zinc-500">Theme</div>
              <div className="font-medium">{settings.theme === 'dark' ? 'Dark' : 'Light'}</div>
            </div>
            <button onClick={() => setSettings(s => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark'}))} className="px-3 py-2 rounded-xl border bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800">Toggle</button>
          </div>

          <label className="text-sm">Currency symbol</label>
          <input value={settings.currency} onChange={e => setSettings(s => ({ ...s, currency: e.target.value }))} className="px-3 py-2 rounded-xl border bg-white/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"/>
        </div>
      </div>

      <div className="rounded-2xl p-4 shadow-sm bg-white/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
        <h2 className="font-semibold mb-3">Accounts</h2>
        <div className="flex flex-col gap-3">
          <div className="flex gap-2">
            <input placeholder="New account name" value={accName} onChange={e => setAccName(e.target.value)} className="flex-1 px-3 py-2 rounded-xl border bg-white/70 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"/>
            <button onClick={() => { if(!accName.trim()) return; addAccount(accName.trim()); setAccName(""); }} className="px-3 py-2 rounded-xl border bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">Add</button>
          </div>
          <ul className="text-sm list-disc pl-5">
            {accounts.map(a => <li key={a.id}>{a.name}</li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
