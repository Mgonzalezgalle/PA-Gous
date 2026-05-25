import { useEffect, useMemo, useState } from 'react';
import { Activity, Building2, ChevronDown, Clock3, DoorOpen, HeartPulse, Menu, Users } from 'lucide-react';
import { portalUsers as initialPortalUsers, tenantDirectory as initialTenantDirectory, unitsData as initialUnitsData } from './data';

const PERIODS = ['2026-01', '2026-02', '2026-03', '2026-04'];
const MONTH_LABELS = {
  '2026-01': 'Enero',
  '2026-02': 'Febrero',
  '2026-03': 'Marzo',
  '2026-04': 'Abril',
};

function formatNumber(value, digits = 1) {
  return Number(value ?? 0).toLocaleString('es-CL', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function formatInteger(value) {
  return Number(value ?? 0).toLocaleString('es-CL', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

function formatPercent(value) {
  return `${Number(value ?? 0).toFixed(2)}%`;
}

function toPercentUnit(value) {
  return Number((value ?? 0) * 100);
}

function barStatus(value) {
  if (value > 10) return 'critical';
  if (value > 5) return 'warning';
  return 'normal';
}

function getPillLabel(value) {
  if (value > 10) return 'Crítico';
  if (value > 5) return 'Alerta';
  return 'Normal';
}

function normalizePeriodMetrics(periodEntry) {
  if (!periodEntry) return null;
  return {
    dot: periodEntry.totals.headcount,
    ht: periodEntry.totals.workedHours,
    hv: periodEntry.totals.vacationHours,
    he: periodEntry.totals.extraHours,
    es: periodEntry.totals.specialHours,
    eh: 0,
    hr: periodEntry.totals.realHours,
    hf: periodEntry.totals.absenceHours,
    hl: periodEntry.totals.medicalLeaveHours,
    fte: periodEntry.totals.fte,
    pf: toPercentUnit(periodEntry.totals.absenceRate),
    pl: toPercentUnit(periodEntry.totals.leaveRate),
    pt: toPercentUnit(periodEntry.totals.totalAbsenceRate),
    cc: periodEntry.centers.map((center) => ({
      cc: center.centerCost,
      dot: center.headcount,
      ht: center.workedHours,
      hv: center.vacationHours,
      he: center.extraHours,
      esp_sin: center.specialHours,
      esp_hk: 0,
      hr: center.realHours,
      hf: center.absenceHours,
      hl: center.medicalLeaveHours,
      fte: center.fte,
      pf: toPercentUnit(center.absenceRate),
      pl: toPercentUnit(center.leaveRate),
      pt: toPercentUnit(center.totalAbsenceRate),
    })),
  };
}

function createEmptyTenantData(tenantId, companyName, clientName) {
  return {
    unitCode: tenantId,
    unitName: companyName,
    clientName,
    periods: PERIODS.map((period) => ({
      period,
      totals: {
        headcount: 0,
        workedHours: 0,
        vacationHours: 0,
        extraHours: 0,
        specialHours: 0,
        realHours: 0,
        absenceHours: 0,
        medicalLeaveHours: 0,
        fte: 0,
        absenceRate: 0,
        leaveRate: 0,
        totalAbsenceRate: 0,
      },
      centers: [],
    })),
  };
}

function buildInitialUserCatalog() {
  return clone(initialPortalUsers);
}

function findUserByIdentifier(userCatalog, identifier) {
  const normalized = identifier.trim().toLowerCase();
  return Object.values(userCatalog).find(
    (user) => user.username?.toLowerCase() === normalized || user.email?.toLowerCase() === normalized,
  );
}

function emailExists(userCatalog, email, excludedUsername) {
  const normalized = email.trim().toLowerCase();
  return Object.entries(userCatalog).some(
    ([username, user]) => username !== excludedUsername && user.email?.toLowerCase() === normalized,
  );
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

const STORAGE_KEYS = {
  users: 'gous.portal.users',
  tenants: 'gous.portal.tenants',
  companies: 'gous.portal.company-data',
};

function readStorage(key, fallback) {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function getAccumulatedMetrics(tenantIds, sourceUnitsData) {
  const byCenter = new Map();
  const totals = {
    dot: 0,
    ht: 0,
    hv: 0,
    he: 0,
    es: 0,
    eh: 0,
    hr: 0,
    hf: 0,
    hl: 0,
  };

  const perTenantPeaks = [];

  tenantIds.forEach((tenantId) => {
    const tenant = sourceUnitsData[tenantId];
    let tenantPeak = 0;
    PERIODS.forEach((period) => {
      const periodEntry = tenant.periods.find((entry) => entry.period === period);
      if (!periodEntry) return;
      const normalized = normalizePeriodMetrics(periodEntry);
      tenantPeak = Math.max(tenantPeak, normalized.dot);
      totals.ht += normalized.ht;
      totals.hv += normalized.hv;
      totals.he += normalized.he;
      totals.es += normalized.es;
      totals.eh += normalized.eh;
      totals.hr += normalized.hr;
      totals.hf += normalized.hf;
      totals.hl += normalized.hl;

      normalized.cc.forEach((row) => {
        const key = tenantIds.length > 1 ? `${row.cc} · ${tenantId}` : row.cc;
        const current = byCenter.get(key) ?? {
          cc: key,
          dot: 0,
          ht: 0,
          hv: 0,
          he: 0,
          esp_sin: 0,
          esp_hk: 0,
          hr: 0,
          hf: 0,
          hl: 0,
        };

        current.dot = Math.max(current.dot, row.dot);
        current.ht += row.ht;
        current.hv += row.hv;
        current.he += row.he;
        current.esp_sin += row.esp_sin;
        current.esp_hk += row.esp_hk;
        current.hr += row.hr;
        current.hf += row.hf;
        current.hl += row.hl;
        byCenter.set(key, current);
      });
    });
    perTenantPeaks.push(tenantPeak);
  });

  totals.dot = perTenantPeaks.reduce((sum, value) => sum + value, 0);
  totals.fte = totals.hr / 176;
  const totalBase = totals.dot * 176 * PERIODS.length;
  totals.pf = totalBase ? (totals.hf / totalBase) * 100 : 0;
  totals.pl = totalBase ? (totals.hl / totalBase) * 100 : 0;
  totals.pt = totals.pf + totals.pl;

  const cc = Array.from(byCenter.values())
    .map((row) => {
      const base = row.dot * 176 * PERIODS.length;
      return {
        ...row,
        fte: row.hr / 176,
        pf: base ? (row.hf / base) * 100 : 0,
        pl: base ? (row.hl / base) * 100 : 0,
        pt: base ? ((row.hf + row.hl) / base) * 100 : 0,
      };
    })
    .sort((left, right) => right.hr - left.hr);

  return { ...totals, cc };
}

function getInsights(data) {
  const list = [];
  if (data.pl > 10) {
    list.push({
      tone: 'critical',
      message: `Licencias elevadas: ${formatPercent(data.pl)} de las horas teóricas en licencia médica (${formatInteger(data.hl)} h).`,
    });
  } else if (data.pl > 5) {
    list.push({
      tone: 'warning',
      message: `Licencias en alerta: ${formatPercent(data.pl)} de las horas teóricas están en licencia (${formatInteger(data.hl)} h).`,
    });
  } else {
    list.push({
      tone: 'ok',
      message: `Licencias bajo control: ${formatPercent(data.pl)} dentro de un rango saludable.`,
    });
  }

  const extraRate = data.ht > 0 ? (data.he / data.ht) * 100 : 0;
  if (extraRate > 8) {
    list.push({
      tone: 'warning',
      message: `Horas extra elevadas: ${formatInteger(data.he)} h extras (${formatPercent(extraRate)}) respecto a las horas trabajadas.`,
    });
  }

  if (data.pf > 2) {
    list.push({
      tone: 'critical',
      message: `Faltas relevantes: ${formatPercent(data.pf)} del total teórico (${formatInteger(data.hf)} h).`,
    });
  } else if (data.pf > 0) {
    list.push({
      tone: 'ok',
      message: `Faltas acotadas: ${formatPercent(data.pf)} con impacto controlado.`,
    });
  }

  if (data.hv > 0) {
    list.push({
      tone: 'ok',
      message: `Vacaciones registradas: ${formatInteger(data.hv)} h descontadas correctamente del cálculo productivo.`,
    });
  }

  if (data.es + data.eh > 0) {
    list.push({
      tone: 'ok',
      message: `Horas esporádicas activas: ${formatInteger(data.es + data.eh)} h consideradas en el período.`,
    });
  }

  return list;
}

function MiniTrend({ values, color }) {
  const width = 320;
  const height = 82;
  const pad = 10;
  const max = Math.max(...values, 1) * 1.15;
  const points = values.map((value, index) => {
    const x = pad + (index * (width - pad * 2)) / Math.max(values.length - 1, 1);
    const y = height - pad - (value / max) * (height - pad * 2);
    return { x, y, value };
  });
  const line = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' ');
  const area = `${line} L ${points.at(-1)?.x ?? 0},${height - pad} L ${points[0]?.x ?? 0},${height - pad} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height + 18}`} className="mini-trend">
      <path d={area} fill={color} opacity="0.12" />
      <path d={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((point, index) => (
        <g key={`${point.x}-${point.y}`}>
          <circle cx={point.x} cy={point.y} r="3.5" fill={color} stroke="white" strokeWidth="1.5" />
          <text x={point.x} y={point.y - 8} textAnchor="middle" className="mini-trend__value">
            {formatNumber(point.value)}
          </text>
          <text x={point.x} y={height + 12} textAnchor="middle" className="mini-trend__label">
            {MONTH_LABELS[PERIODS[index]].slice(0, 3)}
          </text>
        </g>
      ))}
    </svg>
  );
}

function App() {
  const [userCatalog, setUserCatalog] = useState(() => readStorage(STORAGE_KEYS.users, buildInitialUserCatalog()));
  const [tenantCatalog, setTenantCatalog] = useState(() => readStorage(STORAGE_KEYS.tenants, clone(initialTenantDirectory)));
  const [companyData, setCompanyData] = useState(() => readStorage(STORAGE_KEYS.companies, clone(initialUnitsData)));
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [session, setSession] = useState(null);
  const [selectedTenant, setSelectedTenant] = useState('ALL');
  const [selectedPeriod, setSelectedPeriod] = useState('ACUM');
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [adminView, setAdminView] = useState('overview');
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [newCompany, setNewCompany] = useState({
    tenantId: '',
    companyName: '',
    clientName: 'Accor / Ibis Chile',
    city: '',
    username: '',
    email: '',
    password: '',
    displayName: '',
  });
  const [newUser, setNewUser] = useState({
    username: '',
    email: '',
    password: '',
    displayName: '',
    role: 'Cliente',
    scope: 'TENANT',
    clientName: 'Cliente Gous',
    tenants: '',
  });

  const tenantOptions = session?.tenants ?? [];
  const activeTenantIds = useMemo(
    () =>
      (selectedTenant === 'ALL' ? tenantOptions : [selectedTenant]).filter(
        (tenantId) => tenantId && tenantCatalog[tenantId] && companyData[tenantId],
      ),
    [companyData, selectedTenant, tenantCatalog, tenantOptions],
  );
  const isAccumulated = selectedPeriod === 'ACUM';
  const hasValidAccessScope = !session || activeTenantIds.length > 0;

  const currentData = useMemo(() => {
    if (!activeTenantIds.length) return null;
    if (isAccumulated) return getAccumulatedMetrics(activeTenantIds, companyData);

    const periodRows = activeTenantIds
      .map((tenantId) => {
        const entry = companyData[tenantId]?.periods.find((period) => period.period === selectedPeriod);
        if (!entry) return null;
        const normalized = normalizePeriodMetrics(entry);
        return {
          ...normalized,
          cc: normalized.cc.map((row) => ({
            ...row,
            cc: activeTenantIds.length > 1 ? `${row.cc} · ${tenantId}` : row.cc,
          })),
        };
      })
      .filter(Boolean);

    const merged = {
      dot: 0,
      ht: 0,
      hv: 0,
      he: 0,
      es: 0,
      eh: 0,
      hr: 0,
      hf: 0,
      hl: 0,
      fte: 0,
      pf: 0,
      pl: 0,
      pt: 0,
      cc: [],
    };

    periodRows.forEach((row) => {
      merged.dot += row.dot;
      merged.ht += row.ht;
      merged.hv += row.hv;
      merged.he += row.he;
      merged.es += row.es;
      merged.eh += row.eh;
      merged.hr += row.hr;
      merged.hf += row.hf;
      merged.hl += row.hl;
      merged.cc.push(...row.cc);
    });

    merged.fte = merged.hr / 176;
    const base = merged.dot * 176;
    merged.pf = base ? (merged.hf / base) * 100 : 0;
    merged.pl = base ? (merged.hl / base) * 100 : 0;
    merged.pt = merged.pf + merged.pl;
    merged.cc.sort((left, right) => right.hr - left.hr);
    return merged;
  }, [activeTenantIds, companyData, isAccumulated, selectedPeriod]);

  const trendValues = useMemo(() => {
    if (!activeTenantIds.length) return { fte: [], pl: [], he: [] };
    const series = PERIODS.map((period) => {
      const snapshot = activeTenantIds
        .map((tenantId) => normalizePeriodMetrics(companyData[tenantId]?.periods.find((entry) => entry.period === period)))
        .filter(Boolean);
      const merged = snapshot.reduce(
        (accumulator, item) => {
          accumulator.dot += item.dot;
          accumulator.ht += item.ht;
          accumulator.hv += item.hv;
          accumulator.he += item.he;
          accumulator.hr += item.hr;
          accumulator.hf += item.hf;
          accumulator.hl += item.hl;
          return accumulator;
        },
        { dot: 0, ht: 0, hv: 0, he: 0, hr: 0, hf: 0, hl: 0 },
      );
      const base = merged.dot * 176;
      return {
        fte: merged.hr / 176,
        pl: base ? (merged.hl / base) * 100 : 0,
        he: merged.he,
      };
    });
    return {
      fte: series.map((item) => Number(item.fte.toFixed(1))),
      pl: series.map((item) => Number(item.pl.toFixed(2))),
      he: series.map((item) => Number(item.he.toFixed(1))),
    };
  }, [activeTenantIds, companyData]);

  const insights = useMemo(() => (currentData ? getInsights(currentData) : []), [currentData]);
  const extraRate = currentData?.ht ? (currentData.he / currentData.ht) * 100 : 0;
  const absenceByCenter = (currentData?.cc ?? []).filter((row) => row.dot > 0 && row.pt > 0).sort((a, b) => b.pt - a.pt).slice(0, 10);
  const maxAbsence = Math.max(...absenceByCenter.map((row) => row.pt), 1);
  const hourByCenter = (currentData?.cc ?? []).filter((row) => row.ht > 0);
  const maxHours = Math.max(...hourByCenter.map((row) => row.ht), 1);

  const userRows = useMemo(() => Object.entries(userCatalog), [userCatalog]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(userCatalog));
  }, [userCatalog]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEYS.tenants, JSON.stringify(tenantCatalog));
  }, [tenantCatalog]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEYS.companies, JSON.stringify(companyData));
  }, [companyData]);

  function updateUserRow(previousUsername, field, value) {
    setUserCatalog((current) => {
      const next = clone(current);
      const row = next[previousUsername];
      if (!row) return current;
      if (field === 'username') {
        const nextUsername = value.trim().toLowerCase();
        if (!nextUsername || nextUsername === previousUsername || next[nextUsername]) return current;
        delete next[previousUsername];
        next[nextUsername] = { ...row, username: nextUsername };
        return next;
      }
      if (field === 'tenants') {
        row.tenants = value
          .split(',')
          .map((item) => item.trim().toUpperCase())
          .filter((item) => item && tenantCatalog[item]);
      } else if (field === 'email') {
        row.email = value.trim().toLowerCase();
      } else if (field === 'scope') {
        row.scope = value.toUpperCase();
      } else {
        row[field] = value;
      }
      return next;
    });
  }

  function updateTenantRow(tenantId, field, value) {
    setTenantCatalog((current) => ({
      ...current,
      [tenantId]: {
        ...current[tenantId],
        [field]: value,
      },
    }));
    setCompanyData((current) => ({
      ...current,
      [tenantId]: {
        ...current[tenantId],
        unitName: field === 'companyName' ? value : current[tenantId].unitName,
        clientName: field === 'clientName' ? value : current[tenantId].clientName,
      },
    }));
  }

  function createCompany(event) {
    event.preventDefault();
    const tenantId = newCompany.tenantId.trim().toUpperCase();
    const username = newCompany.username.trim().toLowerCase();
    const email = newCompany.email.trim().toLowerCase();
    if (!tenantId || !newCompany.companyName.trim() || !username || !email || !newCompany.password.trim()) return;
    if (tenantCatalog[tenantId] || userCatalog[username] || emailExists(userCatalog, email)) return;

    const nextTenant = {
      tenantId,
      tenantLabel: tenantId,
      companyName: newCompany.companyName.trim(),
      clientName: newCompany.clientName.trim() || 'Cliente Gous',
      industry: 'People Analytics',
      city: newCompany.city.trim() || 'Sin ciudad',
    };

    setTenantCatalog((current) => ({ ...current, [tenantId]: nextTenant }));
    setCompanyData((current) => ({
      ...current,
      [tenantId]: createEmptyTenantData(tenantId, nextTenant.companyName, nextTenant.clientName),
    }));
    setUserCatalog((current) => ({
      ...current,
      [username]: {
        username,
        email,
        password: newCompany.password.trim(),
        displayName: newCompany.displayName.trim() || `Cliente ${tenantId}`,
        role: 'Cliente',
        scope: 'TENANT',
        tenants: [tenantId],
        clientName: nextTenant.companyName,
      },
      central: {
        ...current.central,
        tenants: [...new Set([...(current.central?.tenants ?? []), tenantId])],
      },
      admin: {
        ...current.admin,
        tenants: [...new Set([...(current.admin?.tenants ?? []), tenantId])],
      },
    }));
    setNewCompany({
      tenantId: '',
      companyName: '',
      clientName: 'Accor / Ibis Chile',
      city: '',
      username: '',
      email: '',
      password: '',
      displayName: '',
    });
  }

  function createUser(event) {
    event.preventDefault();
    const username = newUser.username.trim().toLowerCase();
    const email = newUser.email.trim().toLowerCase();
    const tenants = newUser.tenants
      .split(',')
      .map((item) => item.trim().toUpperCase())
      .filter((item) => item && tenantCatalog[item]);

    if (!username || !email || !newUser.password.trim() || !tenants.length) return;
    if (userCatalog[username] || emailExists(userCatalog, email)) return;

    setUserCatalog((current) => ({
      ...current,
      [username]: {
        username,
        email,
        password: newUser.password.trim(),
        displayName: newUser.displayName.trim() || username,
        role: newUser.role,
        scope: newUser.scope.toUpperCase(),
        tenants,
        clientName: newUser.clientName.trim() || 'Cliente Gous',
      },
    }));

    setNewUser({
      username: '',
      email: '',
      password: '',
      displayName: '',
      role: 'Cliente',
      scope: 'TENANT',
      clientName: 'Cliente Gous',
      tenants: '',
    });
  }

  function handleLogin(event) {
    event.preventDefault();
    const user = findUserByIdentifier(userCatalog, identifier);
    if (!user) {
      setError('Usuario no reconocido. Usa uno de los accesos demo para seguir ajustando la experiencia.');
      return;
    }
    if (user.password !== password) {
      setError('La contraseña ingresada no coincide con este usuario.');
      return;
    }
    const validTenants = (user.tenants ?? []).filter((tenantId) => tenantCatalog[tenantId] && companyData[tenantId]);
    if (!validTenants.length) {
      setError('Este usuario no tiene empresas válidas asociadas. Revísalo desde el panel de administración.');
      return;
    }
    setSession({ ...user, tenants: validTenants });
    setSelectedTenant(user.scope === 'TENANT' ? validTenants[0] : 'ALL');
    setSelectedPeriod('ACUM');
    setError('');
  }

  if (!session) {
    return (
      <main className="login-page">
        <div className="login-page__backdrop" />
        <section className="login-card">
          <div className="login-card__brand">
            <span className="brand-mark">gous</span>
            <p>Portal People Analytics</p>
            <h1>Acceso por usuarios y visibilidad por tenant</h1>
            <p className="login-card__description">
              Cada usuario entra con su propia cuenta y hereda exactamente la visibilidad asignada por tenant, cliente o vista centralizada.
            </p>
          </div>

          <form className="login-form" onSubmit={handleLogin}>
            <label className="field">
              <span>Usuario o correo</span>
              <input
                value={identifier}
                onChange={(event) => {
                  setIdentifier(event.target.value);
                  setError('');
                }}
                placeholder="Ej: cliente.ibis o cliente.ibis@gous.cl"
              />
            </label>
            <label className="field">
              <span>Contraseña</span>
              <input
                type="password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError('');
                }}
                placeholder="Ingresa tu clave"
              />
            </label>
            {error ? <div className="login-error">{error}</div> : null}
            <button className="primary-button" type="submit">Ingresar al portal</button>
          </form>

          <div className="login-access">
            {Object.entries(userCatalog).map(([userKey, user]) => (
              <button
                key={userKey}
                type="button"
                className="access-chip"
                onClick={() => {
                  setIdentifier(user.username);
                  setPassword(user.password);
                  setError('');
                }}
              >
                <strong>{user.displayName}</strong>
                <span>{user.username}</span>
              </button>
            ))}
          </div>
        </section>
      </main>
    );
  }

  const currentTenantLabel =
    selectedTenant === 'ALL'
      ? session.clientName
      : `${tenantCatalog[selectedTenant]?.companyName ?? selectedTenant}`;

  const activeTenantCount = selectedTenant === 'ALL' ? activeTenantIds.length : 1;
  const periodLabel = isAccumulated ? 'Enero – Abril 2026' : `${MONTH_LABELS[selectedPeriod]} 2026`;
  const isAdminSession = session.role?.toUpperCase() === 'ADMIN';

  if (!hasValidAccessScope) {
    return (
      <main className="login-page">
        <div className="login-page__backdrop" />
        <section className="login-card">
          <div className="login-card__brand">
            <span className="brand-mark">gous</span>
            <p>Portal People Analytics</p>
            <h1>Acceso incompleto</h1>
            <p className="login-card__description">
              El usuario ingresado existe, pero hoy no tiene empresas válidas conectadas. Puedes volver a ingresar o corregirlo desde el panel admin.
            </p>
          </div>
          <div className="login-form">
            <button className="primary-button" type="button" onClick={() => setSession(null)}>
              Volver al ingreso
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <div className="portal-shell portal-shell--analytics">
      <header className="analytics-header-shell">
        <div className="analytics-header">
          <div className="analytics-header__brand">
            <button className="topbar__menu" type="button" onClick={() => setMobileOpen((current) => !current)}>
              <Menu size={18} />
            </button>
            <img className="analytics-header__logo-image" src="/gous-logo-hoteles.png" alt="Gous Marca la diferencia" />
          </div>

          <div className="analytics-header__profile">
            {isAdminSession ? (
              <button
                type="button"
                className="secondary-button secondary-button--header"
                onClick={() => {
                  setAdminModalOpen(true);
                  setMenuOpen(false);
                }}
              >
                Panel Admin
              </button>
            ) : null}
            <button type="button" className="profile-chip" onClick={() => setMenuOpen((current) => !current)}>
              <span className="profile-chip__meta">
                <strong>{session.displayName}</strong>
                <small>{session.email}</small>
              </span>
              <ChevronDown size={16} />
            </button>
            {menuOpen ? (
              <div className="profile-menu">
                <div className="profile-menu__header">
                  <strong>{session.displayName}</strong>
                  <span>{session.tenants.length} tenant(s) habilitados</span>
                </div>
                <button type="button" className="profile-menu__item">
                  Mis accesos
                </button>
                <button
                  type="button"
                  className="profile-menu__item profile-menu__item--danger"
                  onClick={() => {
                    setSession(null);
                    setIdentifier('');
                    setPassword('');
                    setMenuOpen(false);
                  }}
                >
                  <DoorOpen size={16} />
                  Cerrar sesión
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <section className={`analytics-controls analytics-toolbar ${mobileOpen ? 'analytics-controls--open' : ''}`}>
          <div className="control-group">
            <span className="control-label">Unidad</span>
            <div className="button-group">
              {tenantOptions.map((tenantId) => (
                <button
                  key={tenantId}
                  type="button"
                  className={`segmented-button ${selectedTenant === tenantId ? 'segmented-button--active' : ''}`}
                  onClick={() => setSelectedTenant(tenantId)}
                >
                  {tenantCatalog[tenantId]?.companyName ?? tenantId}
                </button>
              ))}
              {session.scope !== 'TENANT' && tenantOptions.length > 1 ? (
                <button
                  type="button"
                  className={`segmented-button ${selectedTenant === 'ALL' ? 'segmented-button--active' : ''}`}
                  onClick={() => setSelectedTenant('ALL')}
                >
                  Consolidado
                </button>
              ) : null}
            </div>
          </div>

          <div className="control-group">
            <span className="control-label">Período</span>
            <div className="button-group">
              {PERIODS.map((period) => (
                <button
                  key={period}
                  type="button"
                  className={`segmented-button ${selectedPeriod === period ? 'segmented-button--active' : ''}`}
                  onClick={() => setSelectedPeriod(period)}
                >
                  {MONTH_LABELS[period]}
                </button>
              ))}
              <button
                type="button"
                className={`segmented-button ${selectedPeriod === 'ACUM' ? 'segmented-button--active' : ''}`}
                onClick={() => setSelectedPeriod('ACUM')}
              >
                Acumulado
              </button>
            </div>
          </div>
        </section>
      </header>

      <main className="analytics-main">
        <div className="kpi-row">
          <article className="kpi-compact kpi-compact--navy">
            <div className="kpi-compact__content">
              <div>
                <div className="kpi-compact__value">{formatInteger(currentData?.dot)}</div>
                <div className="kpi-compact__label">Dotación Real</div>
                <div className="kpi-compact__sub">{activeTenantCount} empresa(s) visibles</div>
              </div>
              <div className="kpi-compact__icon">
                <Building2 size={34} strokeWidth={2.2} />
              </div>
            </div>
          </article>
          <article className="kpi-compact kpi-compact--teal">
            <div className="kpi-compact__content">
              <div>
                <div className="kpi-compact__value">{formatNumber(currentData?.fte)}</div>
                <div className="kpi-compact__label">FTE Real</div>
                <div className="kpi-compact__sub">hrs reales ÷ 176</div>
              </div>
              <div className="kpi-compact__icon">
                <Users size={34} strokeWidth={2.2} />
              </div>
            </div>
          </article>
          <article className="kpi-compact kpi-compact--blue">
            <div className="kpi-compact__content">
              <div>
                <div className="kpi-compact__value">{formatInteger(currentData?.hr)}</div>
                <div className="kpi-compact__label">Horas Reales</div>
                <div className="kpi-compact__sub">{periodLabel}</div>
              </div>
              <div className="kpi-compact__icon">
                <Clock3 size={34} strokeWidth={2.2} />
              </div>
            </div>
          </article>
          <article className={`kpi-compact ${extraRate > 8 ? 'kpi-compact--amber' : 'kpi-compact--teal'}`}>
            <div className="kpi-compact__content">
              <div>
                <div className="kpi-compact__value">{formatInteger(currentData?.he)}</div>
                <div className="kpi-compact__label">Horas Extras</div>
                <div className="kpi-compact__sub">{formatPercent(extraRate)} de trabajadas</div>
              </div>
              <div className="kpi-compact__icon">
                <Activity size={34} strokeWidth={2.2} />
              </div>
            </div>
          </article>
          <article className={`kpi-compact ${barStatus(currentData?.pl) === 'critical' ? 'kpi-compact--red' : barStatus(currentData?.pl) === 'warning' ? 'kpi-compact--amber' : 'kpi-compact--green'}`}>
            <div className="kpi-compact__content">
              <div>
                <div className="kpi-compact__value">{formatPercent(currentData?.pl)}</div>
                <div className="kpi-compact__label">% Licencias</div>
                <div className="kpi-compact__sub">{formatInteger(currentData?.hl)} hrs</div>
              </div>
              <div className="kpi-compact__icon">
                <HeartPulse size={34} strokeWidth={2.2} />
              </div>
            </div>
          </article>
          <article className={`kpi-compact ${barStatus(currentData?.pt) === 'critical' ? 'kpi-compact--red' : barStatus(currentData?.pt) === 'warning' ? 'kpi-compact--amber' : 'kpi-compact--green'}`}>
            <div className="kpi-compact__content">
              <div>
                <div className="kpi-compact__value">{formatPercent(currentData?.pt)}</div>
                <div className="kpi-compact__label">% Ausentismo Total</div>
                <div className="kpi-compact__sub">faltas + licencias</div>
              </div>
              <div className="kpi-compact__icon">
                <Users size={34} strokeWidth={2.2} />
              </div>
            </div>
          </article>
        </div>

        <div className="insight-stack">
          {insights.map((item) => (
            <article key={item.message} className={`insight-note insight-note--${item.tone}`}>
              <strong>{currentTenantLabel}:</strong> {item.message}
            </article>
          ))}
        </div>

        {isAccumulated ? (
          <section className="month-grid">
            {PERIODS.map((period) => {
              const periodData = activeTenantIds
                .map((tenantId) =>
                  normalizePeriodMetrics(companyData[tenantId]?.periods.find((entry) => entry.period === period)),
                )
                .filter(Boolean)
                .reduce(
                  (accumulator, item) => {
                    accumulator.dot += item.dot;
                    accumulator.ht += item.ht;
                    accumulator.hv += item.hv;
                    accumulator.he += item.he;
                    accumulator.hr += item.hr;
                    accumulator.hf += item.hf;
                    accumulator.hl += item.hl;
                    return accumulator;
                  },
                  { dot: 0, ht: 0, hv: 0, he: 0, hr: 0, hf: 0, hl: 0 },
                );
              const base = periodData.dot * 176;
              const fte = periodData.hr / 176;
              const pf = base ? (periodData.hf / base) * 100 : 0;
              const pl = base ? (periodData.hl / base) * 100 : 0;
              const pt = pf + pl;

              return (
                <article key={period} className="month-card">
                  <div className="month-card__title">{MONTH_LABELS[period]}</div>
                  <div className="month-card__row"><span>Dotación</span><strong>{formatInteger(periodData.dot)}</strong></div>
                  <div className="month-card__row"><span>FTE Real</span><strong>{formatNumber(fte)}</strong></div>
                  <div className="month-card__row"><span>Hrs Reales</span><strong>{formatInteger(periodData.hr)}</strong></div>
                  <div className="month-card__row"><span>Hrs Extras</span><strong>{formatInteger(periodData.he)}</strong></div>
                  <div className="month-card__row"><span>% Licencias</span><strong>{formatPercent(pl)}</strong></div>
                  <div className="month-card__row"><span>% Faltas</span><strong>{formatPercent(pf)}</strong></div>
                  <div className="month-card__row"><span>% Ausentismo</span><strong>{formatPercent(pt)}</strong></div>
                </article>
              );
            })}
          </section>
        ) : null}

        {isAccumulated ? (
          <section className="trend-grid">
            <article className="analytics-card">
              <div className="analytics-card__title">FTE Real <span>evolución mensual</span></div>
              <MiniTrend values={trendValues.fte} color="#2d387d" />
            </article>
            <article className="analytics-card">
              <div className="analytics-card__title">% Licencias <span>evolución mensual</span></div>
              <MiniTrend values={trendValues.pl} color="#c65830" />
            </article>
            <article className="analytics-card">
              <div className="analytics-card__title">Horas Extras <span>evolución mensual</span></div>
              <MiniTrend values={trendValues.he} color="#f2bf42" />
            </article>
          </section>
        ) : null}

        <section className="dual-grid">
          <article className="analytics-card">
            <div className="analytics-card__title">
              % Ausentismo por CC <span>faltas + licencias</span>
            </div>
            <div className="legend-row">
              <span><i className="legend-box legend-box--green" />Normal ≤5%</span>
              <span><i className="legend-box legend-box--amber" />Alerta 5–10%</span>
              <span><i className="legend-box legend-box--red" />Crítico &gt;10%</span>
            </div>
            <div className="bar-list">
              {absenceByCenter.length ? absenceByCenter.map((row) => (
                <div key={row.cc} className="bar-item">
                  <div className="bar-item__label">{row.cc}</div>
                  <div className="bar-track">
                    <div
                      className={`bar-fill bar-fill--${barStatus(row.pt)}`}
                      style={{ width: `${Math.round((row.pt / maxAbsence) * 100)}%` }}
                    >
                      {row.pt > 5 ? formatPercent(row.pt) : ''}
                    </div>
                  </div>
                  <div className="bar-item__value">{formatPercent(row.pt)}</div>
                </div>
              )) : <div className="empty-state">Sin ausentismo registrado</div>}
            </div>
          </article>

          <article className="analytics-card">
            <div className="analytics-card__title">
              Horas por CC <span>trabajadas + extras</span>
            </div>
            <div className="legend-row">
              <span><i className="legend-box legend-box--navy" />Horas reales</span>
              <span><i className="legend-box legend-box--orange" />Extras</span>
            </div>
            <div className="bar-list">
              {hourByCenter.map((row) => (
                <div key={row.cc} className="bar-item">
                  <div className="bar-item__label">{row.cc}</div>
                  <div className="bar-track bar-track--overlay">
                    <div className="bar-fill bar-fill--navy" style={{ width: `${Math.round((row.ht / maxHours) * 100)}%` }} />
                    <div className="bar-fill bar-fill--orange" style={{ width: `${Math.round((row.he / maxHours) * 100)}%` }} />
                  </div>
                  <div className="bar-item__value">{formatInteger(row.hr)}</div>
                </div>
              ))}
            </div>
          </article>
        </section>

        <article className="analytics-card">
          <div className="analytics-card__title">
            Detalle por Centro de Costo — {currentTenantLabel} · {periodLabel}
          </div>
          <div className="table-wrap">
            <table className="analytics-table">
              <thead>
                <tr>
                  <th>CC</th>
                  <th>Dotación</th>
                  <th>Hrs Trab.</th>
                  <th>Hrs Vac (-)</th>
                  <th>Hrs Extras</th>
                  <th>Hrs Esp.</th>
                  <th>Hrs Reales</th>
                  <th>Hrs Falta</th>
                  <th>Hrs Licencia</th>
                  <th>FTE Real</th>
                  <th>% Faltas</th>
                  <th>% Licencias</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {(currentData?.cc ?? []).map((row) => (
                  <tr key={row.cc}>
                    <td className="cell-name">{row.cc}</td>
                    <td>{formatInteger(row.dot)}</td>
                    <td>{formatNumber(row.ht)}</td>
                    <td>{formatNumber(row.hv)}</td>
                    <td>{formatNumber(row.he)}</td>
                    <td>{formatNumber((row.esp_sin ?? 0) + (row.esp_hk ?? 0))}</td>
                    <td>{formatNumber(row.hr)}</td>
                    <td>{formatNumber(row.hf)}</td>
                    <td>{formatNumber(row.hl)}</td>
                    <td>{formatNumber(row.fte)}</td>
                    <td>{formatPercent(row.pf)}</td>
                    <td>{formatPercent(row.pl)}</td>
                    <td>
                      <span className={`state-pill state-pill--${barStatus(row.pt)}`}>
                        {getPillLabel(row.pt)}
                      </span>
                    </td>
                  </tr>
                ))}
                <tr className="total-row">
                  <td className="cell-name">Total</td>
                  <td>{formatInteger(currentData?.dot)}</td>
                  <td>{formatNumber(currentData?.ht)}</td>
                  <td>{formatNumber(currentData?.hv)}</td>
                  <td>{formatNumber(currentData?.he)}</td>
                  <td>{formatNumber((currentData?.es ?? 0) + (currentData?.eh ?? 0))}</td>
                  <td>{formatNumber(currentData?.hr)}</td>
                  <td>{formatNumber(currentData?.hf)}</td>
                  <td>{formatNumber(currentData?.hl)}</td>
                  <td>{formatNumber(currentData?.fte)}</td>
                  <td>{formatPercent(currentData?.pf)}</td>
                  <td>{formatPercent(currentData?.pl)}</td>
                  <td>
                    <span className={`state-pill state-pill--${barStatus(currentData?.pt)}`}>
                      {getPillLabel(currentData?.pt)}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </article>

        <div className="formula-row">
          <div className="formula-pill"><strong>Hrs Reales</strong> = Trabajadas − Vacaciones + Extras + Esporádicos</div>
          <div className="formula-pill"><strong>FTE Real</strong> = Hrs Reales ÷ 176 h</div>
          <div className="formula-pill"><strong>% Ausentismo</strong> = Hrs Falta o Licencia ÷ (Dotación × 176 h)</div>
        </div>
      </main>

      {isAdminSession && adminModalOpen ? (
        <div className="admin-modal-backdrop" onClick={() => setAdminModalOpen(false)}>
          <section className="admin-modal" onClick={(event) => event.stopPropagation()}>
            <div className="admin-modal__header">
              <div>
                <h2>Panel de Administracion</h2>
                <p>Gestion centralizada de empresas, usuarios y permisos</p>
              </div>
              <button type="button" className="admin-modal__close" onClick={() => setAdminModalOpen(false)}>
                Cerrar
              </button>
            </div>

            <div className="admin-menu">
              <button type="button" className={`admin-menu__item ${adminView === 'overview' ? 'admin-menu__item--active' : ''}`} onClick={() => setAdminView('overview')}>Resumen</button>
              <button type="button" className={`admin-menu__item ${adminView === 'companies' ? 'admin-menu__item--active' : ''}`} onClick={() => setAdminView('companies')}>Empresas</button>
              <button type="button" className={`admin-menu__item ${adminView === 'users' ? 'admin-menu__item--active' : ''}`} onClick={() => setAdminView('users')}>Usuarios</button>
              <button type="button" className={`admin-menu__item ${adminView === 'create' ? 'admin-menu__item--active' : ''}`} onClick={() => setAdminView('create')}>Crear</button>
            </div>

            <div className="admin-modal__body">
              {adminView === 'overview' ? (
                <article className="analytics-card admin-card">
                  <div className="admin-central">
                    <div>
                      <small>Usuario central vigente</small>
                      <strong>central</strong>
                      <p>Usuario: `central` · Clave inicial: `GOUS-CENTRAL-2026`</p>
                      <p>Este usuario ve todas las empresas registradas y se actualiza automaticamente cuando creas una nueva.</p>
                    </div>
                    <div className="admin-central__meta">
                      <span>{(userCatalog.central?.tenants ?? []).length} empresas incluidas</span>
                    </div>
                  </div>
                  <div className="admin-summary">
                    <div className="admin-summary__pill">
                      <strong>Administrador Global</strong>
                      <span>matias.gonzalez@gous.cl</span>
                    </div>
                    <div className="admin-summary__pill">
                      <strong>Gestion de permisos</strong>
                      <span>Asigna tenants por usuario desde el menu Usuarios</span>
                    </div>
                  </div>
                </article>
              ) : null}

              {adminView === 'create' ? (
                <div className="admin-grid">
                  <article className="analytics-card admin-card">
                    <div className="analytics-card__title">
                      Crear Empresa
                      <span>nuevo tenant</span>
                    </div>
                    <form className="admin-form" onSubmit={createCompany}>
                      <label className="field"><span>Codigo tenant</span><input value={newCompany.tenantId} onChange={(event) => setNewCompany((current) => ({ ...current, tenantId: event.target.value }))} placeholder="Ej: MZA" /></label>
                      <label className="field"><span>Empresa</span><input value={newCompany.companyName} onChange={(event) => setNewCompany((current) => ({ ...current, companyName: event.target.value }))} placeholder="Nombre empresa" /></label>
                      <label className="field"><span>Cliente</span><input value={newCompany.clientName} onChange={(event) => setNewCompany((current) => ({ ...current, clientName: event.target.value }))} placeholder="Nombre cliente" /></label>
                      <label className="field"><span>Ciudad</span><input value={newCompany.city} onChange={(event) => setNewCompany((current) => ({ ...current, city: event.target.value }))} placeholder="Ciudad" /></label>
                      <label className="field"><span>Usuario inicial</span><input value={newCompany.username} onChange={(event) => setNewCompany((current) => ({ ...current, username: event.target.value }))} placeholder="Ej: cliente.mza" /></label>
                      <label className="field"><span>Correo inicial</span><input value={newCompany.email} onChange={(event) => setNewCompany((current) => ({ ...current, email: event.target.value }))} placeholder="cliente.mza@gous.cl" /></label>
                      <label className="field"><span>Contrasena inicial</span><input value={newCompany.password} onChange={(event) => setNewCompany((current) => ({ ...current, password: event.target.value }))} placeholder="Clave de acceso" /></label>
                      <label className="field"><span>Nombre visible</span><input value={newCompany.displayName} onChange={(event) => setNewCompany((current) => ({ ...current, displayName: event.target.value }))} placeholder="Ej: Cliente MZA" /></label>
                      <button className="primary-button" type="submit">Crear empresa</button>
                    </form>
                  </article>
                  <article className="analytics-card admin-card">
                    <div className="analytics-card__title">
                      Crear Usuario
                      <span>visibilidad controlada</span>
                    </div>
                    <form className="admin-form" onSubmit={createUser}>
                      <label className="field"><span>Usuario</span><input value={newUser.username} onChange={(event) => setNewUser((current) => ({ ...current, username: event.target.value }))} placeholder="Ej: analista.hotel" /></label>
                      <label className="field"><span>Correo</span><input value={newUser.email} onChange={(event) => setNewUser((current) => ({ ...current, email: event.target.value }))} placeholder="analista.hotel@gous.cl" /></label>
                      <label className="field"><span>Contrasena</span><input value={newUser.password} onChange={(event) => setNewUser((current) => ({ ...current, password: event.target.value }))} placeholder="Clave del usuario" /></label>
                      <label className="field"><span>Nombre visible</span><input value={newUser.displayName} onChange={(event) => setNewUser((current) => ({ ...current, displayName: event.target.value }))} placeholder="Nombre a mostrar" /></label>
                      <label className="field"><span>Cliente</span><input value={newUser.clientName} onChange={(event) => setNewUser((current) => ({ ...current, clientName: event.target.value }))} placeholder="Cliente asociado" /></label>
                      <label className="field"><span>Rol</span><input value={newUser.role} onChange={(event) => setNewUser((current) => ({ ...current, role: event.target.value }))} placeholder="Cliente / Admin / Central" /></label>
                      <label className="field"><span>Scope</span><input value={newUser.scope} onChange={(event) => setNewUser((current) => ({ ...current, scope: event.target.value.toUpperCase() }))} placeholder="TENANT / CLIENT / ADMIN" /></label>
                      <label className="field"><span>Tenants</span><input value={newUser.tenants} onChange={(event) => setNewUser((current) => ({ ...current, tenants: event.target.value }))} placeholder="INA, ICA" /></label>
                      <button className="primary-button" type="submit">Crear usuario</button>
                    </form>
                  </article>
                </div>
              ) : null}

              {adminView === 'companies' ? (
                <article className="analytics-card admin-card">
                  <div className="analytics-card__title">
                    Empresas Registradas
                    <span>editable</span>
                  </div>
                  <div className="admin-table-wrap">
                    <table className="analytics-table analytics-table--admin">
                      <thead>
                        <tr>
                          <th>Tenant</th>
                          <th>Empresa</th>
                          <th>Cliente</th>
                          <th>Ciudad</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(tenantCatalog).map(([tenantId, tenant]) => (
                          <tr key={tenantId}>
                            <td className="cell-name">{tenantId}</td>
                            <td><input className="table-input" value={tenant.companyName} onChange={(event) => updateTenantRow(tenantId, 'companyName', event.target.value)} /></td>
                            <td><input className="table-input" value={tenant.clientName} onChange={(event) => updateTenantRow(tenantId, 'clientName', event.target.value)} /></td>
                            <td><input className="table-input" value={tenant.city} onChange={(event) => updateTenantRow(tenantId, 'city', event.target.value)} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </article>
              ) : null}

              {adminView === 'users' ? (
                <article className="analytics-card admin-card">
                  <div className="analytics-card__title">
                    Usuarios de Acceso
                    <span>asignacion de empresas y visibilidad</span>
                  </div>
                  <div className="admin-table-wrap">
                    <table className="analytics-table analytics-table--admin">
                      <thead>
                        <tr>
                          <th>Usuario</th>
                          <th>Email</th>
                          <th>Nombre</th>
                          <th>Rol</th>
                          <th>Scope</th>
                          <th>Cliente</th>
                          <th>Tenants</th>
                          <th>Clave</th>
                        </tr>
                      </thead>
                      <tbody>
                        {userRows.map(([usernameKey, user]) => (
                          <tr key={usernameKey}>
                            <td><input className="table-input table-input--mono" value={usernameKey} onChange={(event) => updateUserRow(usernameKey, 'username', event.target.value)} /></td>
                            <td><input className="table-input" value={user.email} onChange={(event) => updateUserRow(usernameKey, 'email', event.target.value)} /></td>
                            <td><input className="table-input" value={user.displayName} onChange={(event) => updateUserRow(usernameKey, 'displayName', event.target.value)} /></td>
                            <td><input className="table-input" value={user.role} onChange={(event) => updateUserRow(usernameKey, 'role', event.target.value)} /></td>
                            <td><input className="table-input table-input--mono" value={user.scope} onChange={(event) => updateUserRow(usernameKey, 'scope', event.target.value)} /></td>
                            <td><input className="table-input" value={user.clientName} onChange={(event) => updateUserRow(usernameKey, 'clientName', event.target.value)} /></td>
                            <td><input className="table-input table-input--mono" value={(user.tenants ?? []).join(', ')} onChange={(event) => updateUserRow(usernameKey, 'tenants', event.target.value)} /></td>
                            <td><input className="table-input table-input--mono" value={user.password} onChange={(event) => updateUserRow(usernameKey, 'password', event.target.value)} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </article>
              ) : null}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

export default App;
