import { useEffect, useState } from "react";
import { Plus, X, Gift, CreditCard, History } from "lucide-react";
import { api } from "@/api/client";
import { GiftCard, GiftCardTransaction } from "@/types";

function formatPKR(value: number) {
  return new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", maximumFractionDigits: 0 }).format(
    value
  );
}

function IssueCardModal({ onClose, onIssued }: { onClose: () => void; onIssued: (c: GiftCard) => void }) {
  const [amount, setAmount] = useState("1000");
  const [saving, setSaving] = useState(false);
  const [issued, setIssued] = useState<GiftCard | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { data } = await api.post("/gift-cards", { initialValue: Number(amount) });
      setIssued(data);
      onIssued(data);
    } catch (err: any) {
      setError(err.response?.data?.message || "Could not issue this gift card.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-sm p-6 text-center">
        {!issued ? (
          <>
            <h2 className="font-display font-semibold text-lg mb-4">Issue Gift Card</h2>
            {error && <div className="text-sm bg-danger-light text-danger rounded-lg px-3 py-2 mb-4 text-left">{error}</div>}
            <form onSubmit={handleSubmit} className="space-y-3 text-left">
              <div>
                <label className="block text-xs font-medium text-slate mb-1">Card Value (PKR)</label>
                <input className="input" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={onClose} className="btn-ghost flex-1">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary flex-1">
                  {saving ? "Issuing..." : "Issue Card"}
                </button>
              </div>
            </form>
          </>
        ) : (
          <>
            <div className="w-14 h-14 rounded-2xl bg-accent-light text-accent flex items-center justify-center mx-auto mb-4">
              <Gift size={26} />
            </div>
            <div className="text-xs text-slate mb-1">Gift Card Code</div>
            <div className="font-mono text-2xl font-bold tracking-wider mb-2">{issued.code}</div>
            <div className="text-sm text-slate mb-5">Value: {formatPKR(issued.balance)}</div>
            <button onClick={onClose} className="btn-primary w-full">
              Done
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function HistoryModal({ card, onClose }: { card: GiftCard; onClose: () => void }) {
  const [transactions, setTransactions] = useState<GiftCardTransaction[]>([]);

  useEffect(() => {
    api.get(`/gift-cards/${card.id}/history`).then((r) => setTransactions(r.data.transactions));
  }, [card.id]);

  return (
    <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-sm p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-semibold text-lg font-mono">{card.code}</h2>
          <button onClick={onClose} className="text-slate hover:text-ink">
            <X size={20} />
          </button>
        </div>
        <div className="text-sm text-slate mb-4">
          Current balance: <span className="font-semibold text-ink">{formatPKR(card.balance)}</span>
        </div>
        <div className="space-y-1.5 text-sm">
          {transactions.map((t) => (
            <div key={t.id} className="flex justify-between border-b border-black/5 pb-1.5">
              <span className="text-xs text-slate">{new Date(t.createdAt).toLocaleDateString("en-PK")}</span>
              <span className="text-xs text-slate">{t.type}</span>
              <span className={`font-medium ${t.type === "REDEEM" ? "text-danger" : "text-primary"}`}>
                {t.type === "REDEEM" ? "-" : "+"}
                {formatPKR(t.amount)}
              </span>
            </div>
          ))}
          {transactions.length === 0 && <p className="text-slate text-sm">No activity yet.</p>}
        </div>
      </div>
    </div>
  );
}

export default function GiftCards() {
  const [cards, setCards] = useState<GiftCard[]>([]);
  const [search, setSearch] = useState("");
  const [showIssue, setShowIssue] = useState(false);
  const [historyCard, setHistoryCard] = useState<GiftCard | null>(null);

  async function loadCards() {
    const { data } = await api.get("/gift-cards", { params: { search: search || undefined } });
    setCards(data);
  }

  useEffect(() => {
    const t = setTimeout(loadCards, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  async function handleReload(card: GiftCard) {
    const amountStr = prompt(`Reload amount for ${card.code}:`, "500");
    if (!amountStr) return;
    await api.post(`/gift-cards/${card.id}/reload`, { amount: Number(amountStr) });
    loadCards();
  }

  return (
    <div className="p-8 max-w-5xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-display font-semibold">Gift Cards</h1>
          <p className="text-slate text-sm mt-1">{cards.length} cards issued</p>
        </div>
        <button onClick={() => setShowIssue(true)} className="btn-primary flex items-center gap-2">
          <Plus size={18} /> Issue Gift Card
        </button>
      </div>

      <input className="input max-w-sm mb-5" placeholder="Search by code..." value={search} onChange={(e) => setSearch(e.target.value)} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((c) => (
          <div key={c.id} className="card p-4">
            <div className="flex items-center gap-2 mb-2">
              <CreditCard size={16} className="text-accent" />
              <span className="font-mono font-semibold">{c.code}</span>
            </div>
            <div className="text-xl font-display font-bold text-primary mb-1">{formatPKR(c.balance)}</div>
            <div className="text-xs text-slate mb-3">of {formatPKR(c.initialValue)} original value</div>
            <div className="flex gap-2">
              <button onClick={() => handleReload(c)} className="btn-ghost border border-black/10 text-xs flex-1">
                Reload
              </button>
              <button onClick={() => setHistoryCard(c)} className="btn-ghost border border-black/10 text-xs flex-1 flex items-center justify-center gap-1">
                <History size={12} /> History
              </button>
            </div>
          </div>
        ))}
        {cards.length === 0 && <p className="text-slate col-span-full text-center py-10">No gift cards issued yet.</p>}
      </div>

      {showIssue && (
        <IssueCardModal
          onClose={() => {
            setShowIssue(false);
            loadCards();
          }}
          onIssued={() => {}}
        />
      )}
      {historyCard && <HistoryModal card={historyCard} onClose={() => setHistoryCard(null)} />}
    </div>
  );
}
