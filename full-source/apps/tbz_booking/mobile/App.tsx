import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  AppState, BackHandler, FlatList, Image, ImageBackground, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { fetch } from 'expo/fetch';
import { bookingReducer, getShow, initialBooking, layouts, shows, unavailable } from './src/booking';
import { findTheatres, states } from './src/directory';
import type { Region, Theatre } from './src/directory';
import { createPilotClient, createStagingClient, pilotPairingScope, StagingRequestError } from './src/staging';
import type { PilotClient, PilotSnapshot, StagingClient, StagingSnapshot } from './src/staging';
import { seatViews, seatViewRatio } from './src/generated/seat-views';
import { seatViewPair } from './src/seat-view';

const accent = '#DCF875';
const ink = '#F6F5EF';
const subdued = '#ADB3BD';
const surface = '#191D23';
const line = '#363D49';
const background = '#101216';
const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const tabs = ['Movies', 'Theatres', 'Demo checkout'] as const;
type Tab = typeof tabs[number];

function Button({ label, onPress, disabled = false, secondary = false }: {
  label: string; onPress: () => void; disabled?: boolean; secondary?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
    onPress={onPress} style={[styles.button, secondary && styles.secondary, disabled && styles.disabled]}>
    <Text style={secondary ? styles.secondaryText : styles.buttonText}>{label}</Text>
  </Pressable>;
}

function Movies({ changeTab }: { changeTab: (tab: Tab) => void }) {
  return <ScrollView contentContainerStyle={styles.content}>
    <ImageBackground source={require('./assets/generated/hero.webp')} resizeMode="cover" style={styles.hero}>
      <View style={styles.heroCopy}>
        <Text style={styles.eyebrow}>FEATURED DEMO FILM</Text>
        <Text accessibilityRole="header" style={styles.heroTitle}>The Last Frame</Text>
        <Text style={styles.heroMeta}>Telugu · Action thriller</Text>
      </View>
    </ImageBackground>
    <Button label="Try demo booking" onPress={() => changeTab('Demo checkout')} />
    <Button label="Explore theatres" onPress={() => changeTab('Theatres')} secondary />
  </ScrollView>;
}

function Theatres() {
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<Region | null>(null);
  const [theatre, setTheatre] = useState<Theatre | null>(null);
  const matches = useMemo(() => findTheatres(query, region), [query, region]);

  useEffect(() => {
    if (!theatre) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setTheatre(null);
      return true;
    });
    return () => subscription.remove();
  }, [theatre]);

  if (theatre) {
    return <ScrollView contentContainerStyle={styles.content}>
      <Button label="Back to theatres" onPress={() => setTheatre(null)} secondary />
      <Text accessibilityRole="header" style={styles.heading}>{theatre.name}</Text>
      <Text style={styles.body}>{theatre.city}, {theatre.state}</Text>
      {!!theatre.address && <Text style={styles.body}>{theatre.address}{theatre.pin ? ' · ' + theatre.pin : ''}</Text>}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Booking unavailable</Text>
        <Text style={styles.body}>Operator verification is pending for this venue.</Text>
      </View>
    </ScrollView>;
  }

  return <View style={styles.list}>
    <Text accessibilityRole="header" style={styles.heading}>Find a theatre</Text>
    <TextInput accessibilityLabel="Search by theatre, city or postcode" placeholder="Theatre, city or postcode"
      autoCorrect={false} value={query} onChangeText={setQuery} placeholderTextColor={subdued} style={styles.input} />
    <View style={styles.tags}>
      {([null, ...states] as const).map((item) => <Pressable key={item || 'all'}
        accessibilityRole="button" accessibilityState={{ selected: region === item }} onPress={() => setRegion(item)}
        style={[styles.tag, region === item && styles.tagSelected]}>
        <Text style={[styles.tagText, region === item && styles.tagTextSelected]}>{item || 'All states'}</Text>
      </Pressable>)}
    </View>
    <Text accessibilityLiveRegion="polite" style={styles.body}>{matches.length.toLocaleString('en-IN')} provisional theatre listings</Text>
    <FlatList data={matches} keyExtractor={(item) => item.id} keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.theatreRows}
      ListEmptyComponent={<Text style={styles.body}>No theatres match this search.</Text>}
      renderItem={({ item }) => <Pressable onPress={() => setTheatre(item)} accessibilityRole="button" style={styles.card}>
        <Text style={styles.cardTitle}>{item.name}</Text>
        <Text style={styles.body}>{item.city}, {item.state}</Text>
      </Pressable>} />
  </View>;
}

function ShowTimes({ id, disabled, onSelect }: { id: string; disabled: boolean; onSelect: (show: string) => void }) {
  return <View style={styles.showtimes}>
    {shows.map((show) => <Pressable key={show.id} accessibilityRole="button" disabled={disabled}
      accessibilityState={{ selected: id === show.id, disabled }} onPress={() => onSelect(show.id)}
      style={[styles.card, styles.showtime, id === show.id && styles.chosenShow]}>
      <Text style={styles.cardTitle}>{show.time} IST</Text>
      <Text style={styles.body}>{layouts[show.layout].screen}</Text>
      <Text style={styles.body}>{currency.format(show.price)} per seat</Text>
    </Pressable>)}
  </View>;
}

function SeatMap({ show, selected, unavailable, locked, onSelect }: {
  show: ReturnType<typeof getShow>; selected: string[]; unavailable: (seat: string) => boolean;
  locked: boolean; onSelect: (seat: string) => void;
}) {
  const { width } = useWindowDimensions();
  const layout = layouts[show.layout];
  const seatCount = layout.groups.reduce((total, group) => total + group.length, 0);
  const seatWidth = 44;
  const scrolls = width < 86 + seatCount * seatWidth;

  return <View style={styles.card}>
    <Text style={styles.screen}>S C R E E N</Text>
    {scrolls && <Text style={styles.legend}>Swipe sideways to see every seat.</Text>}
    <ScrollView horizontal contentContainerStyle={styles.seatMap}>
      <View style={styles.seatLines}>
        {layout.rows.map((row) => <View key={row} style={[styles.seatRow, row === layout.aisleBefore && styles.aisle]}>
          <Text style={styles.rowLabel}>{row}</Text>
          {layout.groups.map((group) => <View key={group[0]} style={styles.seatGroup}>
            {group.map((number) => {
              const seat = row + number;
              const chosen = selected.includes(seat);
              const blocked = unavailable(seat) && !chosen;
              const wheelchair = layout.wheelchair.includes(seat);
              return <Pressable key={seat} accessibilityRole="button"
                accessibilityLabel={(wheelchair ? 'Wheelchair space ' : 'Seat ') + seat + (blocked ? ', unavailable' : '')}
                accessibilityState={{ selected: chosen, disabled: blocked || locked }} disabled={blocked || locked}
                onPress={() => onSelect(seat)}
                style={[styles.seat, { width: seatWidth }, wheelchair && styles.wheelchair, blocked && styles.blocked, chosen && styles.selected]}>
                <Text style={[styles.seatText, chosen && styles.tagTextSelected]}>{number}</Text>
              </Pressable>;
            })}
          </View>)}
        </View>)}
      </View>
    </ScrollView>
    <Text style={styles.legend}>Yellow: selected · Grey: unavailable · Dashed: wheelchair space</Text>
  </View>;
}

function ViewSeatChoices({ label, seats, active, onSelect }: {
  label: string; seats: string[]; active: string; onSelect: (seat: string) => void;
}) {
  return <View style={styles.seatViewChoices}>
    <Text style={styles.body}>{label}</Text>
    <View style={styles.tags}>
      {seats.map((seat) => <Pressable key={seat} accessibilityRole="button"
        accessibilityLabel={label + ' ' + seat} accessibilityState={{ selected: seat === active }}
        style={[styles.tag, active === seat && styles.tagSelected]} onPress={() => onSelect(seat)}>
        <Text style={[styles.tagText, active === seat && styles.tagTextSelected]}>{seat}</Text>
      </Pressable>)}
    </View>
  </View>;
}

function SeatPerspective({ show, seat, split }: { show: ReturnType<typeof getShow>; seat: string; split: boolean }) {
  const layout = layouts[show.layout];
  const columns = layout.groups.flat();
  const row = layout.rows.find((label) => seat.startsWith(label)) ?? '';
  const column = columns.indexOf(Number(seat.slice(row.length)));
  const offset = column - (columns.length - 1) / 2;
  const position = Math.abs(offset) < 1 ? 'Centre' : offset < 0 ? 'Left side' : 'Right side';
  const label = (layout.wheelchair.includes(seat) ? 'Wheelchair space ' : 'Seat ') + seat;
  const source = seatViews[show.layout + ':' + seat];
  return <View style={[styles.seatPerspective, split && styles.seatPerspectiveSplit]}>
    {source ? <Image source={source} style={[styles.seatViewImage, { aspectRatio: seatViewRatio }]} resizeMode="contain"
      accessible accessibilityLabel={'Simulated screen view from ' + label + ', row ' + row + ', ' + position.toLowerCase()} />
      : <Text style={styles.seatPerspectiveCaption}>This simulated view is unavailable.</Text>}
    <View style={styles.seatPerspectiveCaption}>
      <Text style={styles.cardTitle}>{label}</Text>
      <Text style={styles.body}>{'Row ' + row + ' · ' + position}</Text>
    </View>
  </View>;
}

function SeatViewPreview({ show, selected }: { show: ReturnType<typeof getShow>; selected: string[] }) {
  const [open, setOpen] = useState(false);
  const [compare, setCompare] = useState(false);
  const [focus, setFocus] = useState<string>();
  const [compared, setCompared] = useState<string>();
  const { width, fontScale } = useWindowDimensions();
  const { primary, secondary, alternatives } = seatViewPair(selected, focus, compared);
  if (!primary) return null;

  if (!open) return <Button label="View from your seat" onPress={() => setOpen(true)} secondary />;
  const comparing = compare && Boolean(secondary);
  const split = comparing && width / fontScale >= 630;
  return <View style={[styles.card, styles.seatViewPanel]}>
    <Text accessibilityRole="header" style={styles.cardTitle}>View from your seat</Text>
    <Text style={styles.body}>{layouts[show.layout].screen} · Simulated auditorium</Text>
    {selected.length > 1 && <ViewSeatChoices label="View seat" seats={selected} active={primary} onSelect={(seat) => {
      if (seat === secondary) setCompared(primary);
      setFocus(seat);
    }} />}
    {comparing && secondary && alternatives.length > 1 && <ViewSeatChoices label="Compare with seat" seats={alternatives}
      active={secondary} onSelect={setCompared} />}
    <View style={[styles.seatViewPair, split && styles.seatViewPairWide]}>
      <SeatPerspective show={show} seat={primary} split={split} />
      {comparing && secondary && <SeatPerspective show={show} seat={secondary} split={split} />}
    </View>
    {secondary && <Button label={comparing ? 'Show one seat' : 'Compare two seats'} onPress={() => setCompare(!compare)} secondary />}
    <Button label="Hide seat view" onPress={() => setOpen(false)} secondary />
  </View>;
}

function StagingCheckout({ active, onDisconnect }: { active: boolean; onDisconnect: () => void }) {
  const [pairing, setPairing] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [client, setClient] = useState<StagingClient>();
  const [showId, setShowId] = useState(shows[0].id);
  const [latestSnapshot, setSnapshot] = useState<StagingSnapshot>();
  const [selected, setSelected] = useState<string[]>([]);
  const [hold, setHold] = useState<string>();
  const [notice, setNotice] = useState('');
  const [reference, setReference] = useState<string>();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const refreshRequested = useRef(false);
  const connected = useRef<StagingClient | undefined>(undefined);
  const currentRequest = useRef<{ showId: string; hold?: string }>({ showId: shows[0].id });
  const unconfirmedHold = useRef<{ key: string; seats: string[] } | undefined>(undefined);
  const wasVisible = useRef(active);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [canRetryHold, setCanRetryHold] = useState(false);
  const [clock, setClock] = useState(Date.now());
  const [offset, setOffset] = useState(0);
  const snapshot = latestSnapshot?.showId === showId ? latestSnapshot : undefined;
  const attempt = snapshot?.attempt;
  const held = attempt?.state === 'held';
  const remaining = held ? Math.max(0, Math.ceil((attempt.expiresAt * 1000 - clock - offset) / 1000)) : 0;
  const show = getShow(showId);

  useEffect(() => {
    if (!held) return;
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [held]);

  const request = useCallback(async function updateAvailability(
    connection: StagingClient, id: string, key?: string, change?: Parameters<StagingClient>[2],
  ): Promise<boolean> {
    if (pending.current) {
      if (!change) refreshRequested.current = true;
      return false;
    }
    pending.current = true;
    setBusy(true);
    const showChanged = id !== currentRequest.current.showId;
    currentRequest.current = { showId: id, hold: key };
    if (showChanged || change?.action === 'hold') setReference(undefined);
    if (change?.action === 'hold' && key) {
      unconfirmedHold.current = { key, seats: change.seats };
      setHold(key);
    }
    setCanRetryHold(false);
    try {
      const result = await connection(id, key, change);
      const now = Date.now();
      setClock(now);
      setOffset(result.serverNow * 1000 - now);
      setSnapshot(result);
      const current = result.attempt;
      if (!current && key && unconfirmedHold.current?.key === key) {
        // The first write could still reach the server. Retry only that same attempt.
        setNotice('Staging has no hold result yet. Retry the same selection or refresh again.');
        setCanRetryHold(true);
        setNeedsRefresh(false);
        return true;
      }
      unconfirmedHold.current = undefined;
      const activeKey = current?.state === 'held' ? key : undefined;
      currentRequest.current = { showId: id, hold: activeKey };
      setHold(activeKey);
      setSelected((previous) => current?.state === 'held' ? current.seats
        : key || showChanged ? [] : previous.filter((seat) => !result.unavailable.includes(seat)));
      if (current?.state === 'confirmed' && current.reference) setReference(current.reference);
      setNotice(current?.state === 'released' ? 'Test seats released.'
        : current?.state === 'expired' ? 'The hold expired. Choose your seats again.' : '');
      setNeedsRefresh(false);
      return true;
    } catch (error) {
      if (change?.action === 'hold' && error instanceof StagingRequestError && [400, 409].includes(error.status ?? 0)) {
        unconfirmedHold.current = undefined;
        currentRequest.current = { showId: id };
        setHold(undefined);
      }
      setNotice(error instanceof Error ? error.message : 'The staging request failed.');
      setNeedsRefresh(true);
      return false;
    } finally {
      pending.current = false;
      if (refreshRequested.current && connected.current) {
        refreshRequested.current = false;
        const latest = currentRequest.current;
        void updateAvailability(connected.current, latest.showId, latest.hold);
      } else {
        refreshRequested.current = false;
        setBusy(false);
      }
    }
  }, []);

  const refreshAvailability = useCallback(() => {
    const connection = connected.current;
    if (!connection) return;
    const latest = currentRequest.current;
    void request(connection, latest.showId, latest.hold);
  }, [request]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      setClock(Date.now());
      refreshAvailability();
    });
    return () => subscription.remove();
  }, [refreshAvailability]);

  useEffect(() => {
    if (active && !wasVisible.current) refreshAvailability();
    wasVisible.current = active;
  }, [active, refreshAvailability]);

  useEffect(() => {
    if (held && remaining === 0) refreshAvailability();
  }, [held, remaining, refreshAvailability]);

  async function connect() {
    try {
      const connection = createStagingClient(pairing, username, password, fetch);
      if (await request(connection, showId)) {
        connected.current = connection;
        setClient(() => connection);
        setPairing('');
        setUsername('');
        setPassword('');
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Enter your staging details.');
    }
  }

  return <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Text accessibilityRole="header" style={styles.heading}>Shared staging demo</Text>
    <Text style={styles.body}>The Last Frame · Fictional seats shared with the WordPress draft</Text>
    {!client ? <View style={styles.card}>
      <Text style={styles.body}>Create a key in WordPress under Tools → TBZ Mobile Preview. Use the staging browser login to connect.</Text>
      <TextInput accessibilityLabel="Pairing key" placeholder="Pairing key" placeholderTextColor={subdued}
        autoCapitalize="none" autoCorrect={false} autoComplete="off" secureTextEntry value={pairing} onChangeText={setPairing} style={styles.input} />
      <TextInput accessibilityLabel="Staging browser username" placeholder="Staging browser username" placeholderTextColor={subdued}
        autoCapitalize="none" autoCorrect={false} autoComplete="off" value={username} onChangeText={setUsername} style={styles.input} />
      <TextInput accessibilityLabel="Staging browser password" placeholder="Staging browser password" placeholderTextColor={subdued}
        autoCapitalize="none" autoComplete="off" secureTextEntry value={password} onChangeText={setPassword} style={styles.input} />
      <Button label="Connect to staging" disabled={busy} onPress={() => void connect()} />
    </View> : <>
      {busy && <Text style={styles.body} accessibilityLiveRegion="polite">Checking shared availability…</Text>}
      <ShowTimes id={show.id} disabled={busy || Boolean(hold)} onSelect={(id) => {
        if (id === showId || pending.current || currentRequest.current.hold) return;
        setShowId(id);
        setSnapshot(undefined);
        setSelected([]);
        void request(client, id);
      }} />
      {snapshot && <SeatMap show={show} selected={selected} unavailable={(seat) => snapshot.unavailable.includes(seat)}
        locked={busy || needsRefresh || Boolean(hold)} onSelect={(seat) => setSelected((current) => current.includes(seat)
          ? current.filter((item) => item !== seat) : current.length < 4 ? [...current, seat] : current)} />}
      <SeatViewPreview key={show.id} show={show} selected={selected} />
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{selected.length ? selected.join(', ') : 'Choose up to four seats'}</Text>
        <Text style={styles.body}>Test total · {currency.format((snapshot?.price ?? show.price) * selected.length)}</Text>
        {held ? <>
          <Text style={styles.hold}>Hold expires in {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</Text>
          <Button label="Confirm shared test booking" disabled={busy || needsRefresh || !remaining}
            onPress={() => void request(client, showId, hold, { action: 'confirm' })} />
          <Button label="Release shared test seats" disabled={busy || needsRefresh}
            onPress={() => void request(client, showId, hold, { action: 'release' })} secondary />
        </> : canRetryHold ? <Button label="Retry the same test hold" disabled={busy || needsRefresh} onPress={() => {
          const attempt = unconfirmedHold.current;
          if (attempt) void request(client, showId, attempt.key, { action: 'hold', seats: attempt.seats });
        }} /> : <Button label="Hold shared test seats" disabled={busy || needsRefresh || !snapshot || !selected.length || Boolean(hold)}
          onPress={() => void request(client, showId, snapshot?.nextHoldKey, { action: 'hold', seats: selected })} />}
        <Button label="Refresh shared availability" disabled={busy} onPress={refreshAvailability} secondary />
      </View>
    </>}
    {!!reference && <Text accessibilityLiveRegion="polite" style={styles.hold}>Last confirmed test booking · {reference}</Text>}
    {!!notice && <Text accessibilityLiveRegion="polite" style={styles.hold}>{notice}</Text>}
    <Button label={hold ? 'Leave shared demo and let hold expire' : 'Return to device demo'} disabled={busy} onPress={onDisconnect} secondary />
  </ScrollView>;
}

function PilotCheckout({ onDisconnect }: { onDisconnect: () => void }) {
  const [pairing, setPairing] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [client, setClient] = useState<PilotClient>();
  const [scope, setScope] = useState<string>();
  const [reconnecting, setReconnecting] = useState(false);
  const [snapshot, setSnapshot] = useState<PilotSnapshot>();
  const [selected, setSelected] = useState<string[]>([]);
  const [key, setKey] = useState<string>();
  const [paymentPending, setPaymentPending] = useState(false);
  const [paymentUrl, setPaymentUrl] = useState<string>();
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [deadline, setDeadline] = useState(0);
  const [clock, setClock] = useState(Date.now());
  const inFlight = useRef(false);
  const held = snapshot?.attempt?.state === 'held';
  const receipt = snapshot?.attempt?.state === 'confirmed' ? snapshot.attempt : null;
  const remaining = Math.max(0, Math.ceil((deadline - clock) / 1000));
  const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

  useEffect(() => {
    if (!held) return;
    const refreshClock = () => setClock(Date.now());
    const timer = setInterval(refreshClock, 1000);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshClock();
    });
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, [held]);

  async function request(connection: PilotClient, attemptKey?: string, change?: Parameters<PilotClient>[1]) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    if (change?.action === 'hold') setKey(attemptKey);
    if (change?.action === 'start_gateway') setPaymentPending(true);
    try {
      const result = await connection(attemptKey, change);
      const attempt = result.attempt;
      const now = Date.now();
      setClock(now);
      setDeadline(attempt?.state === 'held' ? now + (attempt.expiresAt - result.serverNow) * 1000 : 0);
      setSnapshot(result);
      setSelected((previous) => attempt?.state === 'held' ? attempt.seats
        : attemptKey ? [] : previous.filter((seat) => !result.unavailable.includes(seat)));
      const status = result.payment?.status;
      const settled = status === 'approved' || status === 'cancelled' || status === 'expired' || attempt?.state === 'confirmed';
      if (settled) setPaymentPending(false);
      if (result.payment?.url || settled || attempt?.state !== 'held') setPaymentUrl(result.payment?.url);
      if (attempt?.state !== 'held' && attempt?.state !== 'confirmed' && (!paymentPending || settled)) setKey(undefined);
      setNotice(status === 'created' && result.payment?.url ? 'Open Razorpay Test Mode, then return here to verify.'
        : status === 'created' || status === 'partially_paid' ? 'Razorpay has no full capture yet.'
        : attempt?.state === 'expired' ? 'The seat hold expired.'
        : attempt?.state === 'released' ? 'Test seats released.' : '');
      setNeedsRefresh(false);
      return true;
    } catch (error) {
      if (client && error instanceof StagingRequestError && error.code === 'tbz_mobile_pilot_pairing') {
        setReconnecting(true);
      }
      if (error instanceof StagingRequestError && (error.code === 'tbz_gateway_late'
        || (error.code === 'tbz_gateway_missing' && (!held || !remaining)))) {
        setPaymentPending(false);
        setPaymentUrl(undefined);
      }
      setNotice(error instanceof Error ? error.message : 'The staging request failed.');
      setNeedsRefresh(true);
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function connect() {
    try {
      const pairingScope = pilotPairingScope(pairing);
      const connection = createPilotClient(pairing, username, password, fetch, scope);
      if (await request(connection, key)) {
        setClient(() => connection);
        setScope(pairingScope);
        setReconnecting(false);
        setPairing('');
        setUsername('');
        setPassword('');
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Enter your staging details.');
    }
  }

  const show = snapshot?.show;
  const nameFor = (id: string) => {
    for (const row of show?.rows ?? []) {
      const seat = row.seats.find((item) => item.key === id);
      if (seat) return row.section + ' row ' + row.label + ' seat ' + seat.label;
    }
    return '';
  };

  return <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Text accessibilityRole="header" style={styles.heading}>Pilot checkout</Text>
    <Text style={styles.body}>Private staging test. Tickets have no admission value.</Text>
    {reconnecting || !client || !show || !snapshot ? <View style={styles.card}>
      <Text style={styles.body}>{reconnecting
        ? 'Create a replacement code for the same show and WordPress account. Your current attempt stays in this app session.'
        : 'Create a pilot pairing in WordPress under TBZ Test Checkout. Use your staging browser login to connect.'}</Text>
      {([
        ['Pilot pairing code', pairing, setPairing, true],
        ['Staging browser username', username, setUsername, false],
        ['Staging browser password', password, setPassword, true],
      ] as const).map(([label, value, update, secret]) => <TextInput key={label} accessibilityLabel={label}
        placeholder={label} placeholderTextColor={subdued} autoCapitalize="none" autoCorrect={false} autoComplete="off"
        secureTextEntry={secret} value={value} onChangeText={update} style={styles.input} />)}
      <Button label="Connect to pilot checkout" disabled={busy} onPress={() => void connect()} />
    </View> : <>
      <Text accessibilityRole="header" style={styles.cardTitle}>{show.film}</Text>
      <Text style={styles.body}>{show.venue} · {show.screen}</Text>
      <Text style={styles.body}>{new Date(show.startsAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST · {money.format(show.priceMinor / 100)} per seat</Text>
      {receipt ? <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>Test booking confirmed</Text>
        <Text selectable style={styles.hold}>{receipt.reference}</Text>
        <Text style={styles.body}>{receipt.seats.map(nameFor).join(' · ')}</Text>
        <Text style={styles.body}>Give the reference to the assigned box-office tester.</Text>
        <Button label="Start another test booking" disabled={busy} onPress={() => {
          setKey(undefined);
          void request(client);
        }} />
      </View> : <>
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.cardTitle}>Allocated seats by row</Text>
          {show.rows.map((row) => <View key={JSON.stringify([row.section, row.label])} style={row.aisleBefore && styles.aisle}>
            <Text style={styles.body}>{row.section} · Row {row.label}</Text>
            <View style={styles.pilotSeatRow}>
              {row.seats.map((seat) => {
                const chosen = selected.includes(seat.key);
                const blocked = snapshot.unavailable.includes(seat.key) && !chosen;
                const disabled = busy || needsRefresh || Boolean(key) || blocked;
                return <Pressable key={seat.key} accessibilityRole="button"
                  accessibilityLabel={nameFor(seat.key) + (seat.kind === 'wheelchair' ? ', wheelchair space' : '')}
                  accessibilityState={{ selected: chosen, disabled }} disabled={disabled}
                  onPress={() => setSelected((current) => current.includes(seat.key)
                    ? current.filter((id) => id !== seat.key) : current.length < 4 ? [...current, seat.key] : current)}
                  style={[styles.seat, styles.pilotSeat, seat.kind === 'wheelchair' && styles.wheelchair, blocked && styles.blocked, chosen && styles.selected]}>
                  <Text style={chosen ? styles.buttonText : styles.seatText}>{seat.label}</Text>
                </Pressable>;
              })}
            </View>
          </View>)}
        </View>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{selected.length ? selected.map(nameFor).join(' · ') : 'Choose up to four allocated seats'}</Text>
          <Text style={styles.body}>Test total · {money.format(show.priceMinor * selected.length / 100)}</Text>
          {held && <Text style={styles.hold}>{remaining
            ? 'Hold expires in ' + Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0')
            : 'The hold expired. Refresh or check the payment status.'}</Text>}
          {!key && <Button label="Hold pilot seats" disabled={busy || needsRefresh || !selected.length}
            onPress={() => void request(client, snapshot.nextHoldKey, { action: 'hold', seats: selected })} />}
          {held && show.paymentMode === 'simulation' && <Button label="Confirm simulated booking" disabled={busy || needsRefresh || !remaining}
            onPress={() => void request(client, key, { action: 'confirm' })} />}
          {held && show.paymentMode === 'razorpay_test' && <Button label="Prepare Razorpay test payment" disabled={busy || needsRefresh || !remaining}
            onPress={() => void request(client, key, { action: 'start_gateway' })} />}
          {!!paymentUrl && remaining > 0 && <Button label="Open Razorpay Test Mode" disabled={busy || needsRefresh}
            onPress={() => void Linking.openURL(paymentUrl).catch(() => setNotice('The checkout link could not be opened.'))} />}
          {paymentPending && <Button label="Verify Razorpay test payment" disabled={busy}
            onPress={() => void request(client, key, { action: 'check_gateway' })} secondary />}
          {held && <Button label="Release pilot seats" disabled={busy || needsRefresh}
            onPress={() => void request(client, key, { action: 'release' })} secondary />}
          <Button label="Refresh pilot availability" disabled={busy}
            onPress={() => void request(client, key)} secondary />
        </View>
      </>}
    </>}
    {!!notice && <Text accessibilityLiveRegion="polite" style={styles.hold}>{notice}</Text>}
    {client && !reconnecting && <Button label="Enter a replacement pairing code" disabled={busy}
      onPress={() => setReconnecting(true)} secondary />}
    <Button label="Leave pilot checkout" disabled={busy} onPress={onDisconnect} secondary />
  </ScrollView>;
}

function CinemaApp() {
  const [tab, changeTab] = useState<Tab>('Movies');
  const [booking, dispatch] = useReducer(bookingReducer, initialBooking);
  const [clock, setClock] = useState(Date.now());
  const [shared, setShared] = useState(false);
  const [pilot, setPilot] = useState(false);
  const show = getShow(booking.showId);
  const remaining = booking.expiresAt ? Math.max(0, Math.ceil((booking.expiresAt - clock) / 1000)) : 0;
  const time = Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0');

  useEffect(() => {
    if (!booking.expiresAt) return;
    const updateHold = () => {
      const now = Date.now();
      setClock(now);
      dispatch({ type: 'tick', now });
    };
    const id = setInterval(updateHold, 1000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') updateHold();
    });
    return () => {
      clearInterval(id);
      subscription.remove();
    };
  }, [booking.expiresAt]);

  return <SafeAreaView style={styles.safe}>
    <StatusBar style="light" />
    <View style={styles.header}><Text style={styles.logomark}>TBZ</Text><Text style={styles.brand}>Cinema</Text></View>
    <View style={styles.tabbar} accessibilityRole="tablist">
      {tabs.map((item) => <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: tab === item }}
        onPress={() => changeTab(item)} style={[styles.tab, tab === item && styles.activeTab]}>
        <Text style={[styles.tabText, tab === item && styles.activeTabText]}>{item}</Text>
      </Pressable>)}
    </View>

    {tab === 'Movies' && <Movies changeTab={changeTab} />}
    {tab === 'Theatres' && <Theatres />}
    {shared && <View style={{ flex: 1, display: tab === 'Demo checkout' ? 'flex' : 'none' }}>
      <StagingCheckout active={tab === 'Demo checkout'} onDisconnect={() => setShared(false)} />
    </View>}
    {pilot && <View style={{ flex: 1, display: tab === 'Demo checkout' ? 'flex' : 'none' }}>
      <PilotCheckout onDisconnect={() => setPilot(false)} />
    </View>}
    {tab === 'Demo checkout' && !shared && !pilot && <ScrollView contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.heading}>Choose your seats</Text>
      <Text style={styles.body}>The Last Frame · Fictional inventory on this device</Text>
      <Button label="Connect to shared staging" onPress={() => setShared(true)} secondary />
      <Button label="Connect to pilot checkout" onPress={() => setPilot(true)} secondary />
      <ShowTimes id={show.id} disabled={Boolean(booking.expiresAt)} onSelect={(id) => dispatch({ type: 'show', id })} />
      <SeatMap show={show} selected={booking.selected} unavailable={(seat) => unavailable(seat, show, booking)}
        locked={Boolean(booking.expiresAt)} onSelect={(id) => dispatch({ type: 'seat', id })} />
      <SeatViewPreview key={show.id} show={show} selected={booking.selected} />
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{booking.selected.length ? booking.selected.join(', ') : 'Select up to four seats'}</Text>
        <Text style={styles.body}>Test total · {currency.format(show.price * booking.selected.length)}</Text>
        {booking.expiresAt ? <>
          <Text style={styles.hold}>Hold expires in {time}</Text>
          <Button label="Confirm demo booking" onPress={() => dispatch({ type: 'confirm', now: Date.now() })} />
          <Button label="Release test seats" onPress={() => dispatch({ type: 'release' })} secondary />
        </> : <Button label="Hold demo seats" disabled={!booking.selected.length} onPress={() => {
          const now = Date.now();
          setClock(now);
          dispatch({ type: 'hold', now });
        }} />}
        {!!booking.notice && <Text accessibilityLiveRegion="polite" style={styles.hold}>{booking.notice}</Text>}
      </View>
      {!booking.expiresAt && Object.values(booking.sold).some((seats) => seats.length) &&
        <Button label="Reset device demo seats" onPress={() => dispatch({ type: 'reset' })} secondary />}
    </ScrollView>}
  </SafeAreaView>;
}

export default function App() {
  return <SafeAreaProvider><CinemaApp /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: background },
  header: { paddingHorizontal: 17, paddingVertical: 12, flexDirection: 'row', gap: 8, alignItems: 'center' },
  logomark: { backgroundColor: accent, color: background, fontSize: 20, fontWeight: '900', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 },
  brand: { color: ink, fontSize: 21, fontWeight: '800' },
  tabbar: { flexDirection: 'row', paddingHorizontal: 12, borderBottomColor: line, borderBottomWidth: 1 },
  tab: { flex: 1, minHeight: 46, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  activeTab: { borderBottomColor: accent },
  tabText: { color: subdued, textAlign: 'center', fontWeight: '600', fontSize: 13 },
  activeTabText: { color: accent },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  hero: { minHeight: 322, justifyContent: 'flex-end', borderRadius: 16, overflow: 'hidden' },
  heroCopy: { gap: 4, padding: 20, backgroundColor: 'rgba(13, 16, 24, 0.82)' },
  eyebrow: { color: accent, fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  heroTitle: { color: ink, fontSize: 40, fontWeight: '900', letterSpacing: -1.2 },
  heroMeta: { color: ink, fontWeight: '600' },
  heading: { color: ink, fontSize: 29, fontWeight: '800', letterSpacing: -0.8 },
  body: { color: subdued, lineHeight: 20 },
  button: { minHeight: 46, borderRadius: 8, backgroundColor: accent, borderColor: accent, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, justifyContent: 'center', alignItems: 'center' },
  buttonText: { color: background, fontWeight: '800', textAlign: 'center' },
  secondary: { backgroundColor: surface, borderColor: line },
  secondaryText: { color: ink, fontWeight: '700', textAlign: 'center' },
  disabled: { opacity: 0.45 },
  list: { flex: 1, paddingHorizontal: 16, paddingTop: 16, gap: 10 },
  input: { color: ink, backgroundColor: surface, borderWidth: 1, borderColor: line, borderRadius: 8, minHeight: 46, paddingHorizontal: 12 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { paddingHorizontal: 10, minHeight: 44, justifyContent: 'center', borderRadius: 6, borderWidth: 1, borderColor: line },
  tagSelected: { backgroundColor: accent, borderColor: accent },
  tagText: { color: ink, fontWeight: '600' },
  tagTextSelected: { color: background },
  theatreRows: { gap: 7, paddingBottom: 18 },
  card: { padding: 12, gap: 5, borderWidth: 1, borderColor: line, borderRadius: 10, backgroundColor: surface },
  cardTitle: { color: ink, fontWeight: '700', fontSize: 16 },
  showtimes: { gap: 8, flexDirection: 'row' },
  showtime: { flex: 1 },
  chosenShow: { borderColor: accent },
  screen: { color: accent, textAlign: 'center', fontWeight: '700', borderTopColor: accent, borderTopWidth: 1, paddingVertical: 7 },
  seatMap: { flexGrow: 1, justifyContent: 'center' },
  seatViewPanel: { gap: 10 },
  seatViewChoices: { gap: 5 },
  seatViewPair: { gap: 10 },
  seatViewPairWide: { flexDirection: 'row' },
  seatPerspective: { borderWidth: 1, borderColor: line, borderRadius: 8, overflow: 'hidden', backgroundColor: background },
  seatPerspectiveSplit: { flex: 1, minWidth: 0 },
  seatViewImage: { width: '100%', backgroundColor: '#080B12' },
  seatPerspectiveCaption: { paddingHorizontal: 10, paddingVertical: 8, gap: 2 },
  seatLines: { gap: 5 },
  seatRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4 },
  rowLabel: { width: 12, color: subdued, fontSize: 11 },
  seatGroup: { flexDirection: 'row', gap: 2 },
  pilotSeatRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginVertical: 4 },
  pilotSeat: { minWidth: 44, minHeight: 44, height: 'auto', paddingHorizontal: 6, paddingVertical: 4 },
  seat: { height: 44, borderWidth: 1, borderColor: '#7789A3', borderRadius: 4, justifyContent: 'center', alignItems: 'center', backgroundColor: '#252D3B' },
  seatText: { color: ink, fontSize: 12, fontWeight: '700' },
  wheelchair: { borderStyle: 'dashed' },
  blocked: { backgroundColor: '#515459', borderColor: '#515459', opacity: 0.5 },
  selected: { backgroundColor: accent, borderColor: accent },
  aisle: { marginTop: 6 },
  legend: { color: subdued, fontSize: 12, paddingTop: 6 },
  hold: { color: accent, fontWeight: '600', paddingVertical: 6 },
});
