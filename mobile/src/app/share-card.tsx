import { Image } from "expo-image";
import { File } from "expo-file-system";
import { router, useLocalSearchParams } from "expo-router";
import * as Sharing from "expo-sharing";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { PixelRatio, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { captureRef } from "react-native-view-shot";

import { Button, Hint, Icon, Row, Switch } from "@/components/ui";
import { fmtDate, lang, t as tr } from "@/i18n/device";
import { ageOn, daysBetween, formatAge } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { MILESTONES } from "@/lib/compose";
import { CATEGORY_LABELS, getEntry, type OwnedEntry } from "@/lib/db";
import { reportError, track } from "@/lib/monitoring";
import { photoUri } from "@/lib/photos";
import { cardText, isShareable } from "@/lib/share-card";
import { FONT, makeStyles, radius, type, useTheme } from "@/theme";

const OUT_W = 1080; // output pixels, 4:5
const OUT_H = 1350;
// captureRef sizes are points on iOS (rendered at device scale) and pixels on Android
const px = (n: number) => (Platform.OS === "ios" ? n / PixelRatio.get() : n);

export default function ShareCard() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { baby } = useBaby();
  const db = useSQLiteContext();
  const { top, bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const styles = useStyles();
  const { tokens: t } = useTheme();
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const [entry, setEntry] = useState<OwnedEntry | null>(null);
  const [showName, setShowName] = useState(true);
  const [showAge, setShowAge] = useState(true);
  const [photoReady, setPhotoReady] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    getEntry(db, id)
      .then((e) => !cancelled && e && isShareable(e.category) && setEntry(e))
      .catch(() => !cancelled && setError(tr("share.error")));
    return () => {
      cancelled = true;
    };
  }, [db, id]);
  const photo = photoFailed ? undefined : entry?.photos[0];
  const share = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    let uri: string | undefined;
    try {
      uri = await captureRef(cardRef, { format: "png", quality: 1, result: "tmpfile", width: px(OUT_W), height: px(OUT_H) });
      await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: tr("share.title") });
      track("share_card");
    } catch (e) {
      reportError("share_card", e);
      setError(tr("share.error"));
    } finally {
      if (uri) try { new File(uri.startsWith("file://") ? uri : `file://${uri}`).delete(); } catch {} // temp file, best effort
      busyRef.current = false;
      setBusy(false);
    }
  };
  const cardW = Math.min(width - 40, 420);
  const scale = cardW / 360; // type sizes below are designed for a 360pt card
  const ms = entry && MILESTONES.find((x) => x.tag === entry.milestone_tag);
  const text = entry ? cardText(entry, ms ? tr(ms.key) : null, tr(CATEGORY_LABELS[entry.category])) : "";
  const age = entry && baby && showAge && daysBetween(baby.birth_date, entry.date) >= 0 ? formatAge(ageOn(baby.birth_date, entry.date), lang) : null;
  const date = entry ? fmtDate(entry.date, { year: "numeric", month: "long", day: "numeric" }) : "";
  const meta = [date, age].filter(Boolean).join(" · ");
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: top + 16, paddingBottom: bottom + 20 }]}>
      <Pressable testID="share-back" accessibilityRole="button" accessibilityLabel={tr("common.back")} onPress={() => router.back()} hitSlop={8} style={styles.back}>
        <Icon name="chevronLeft" size={20} color={t.text} />
      </Pressable>
      <Text accessibilityRole="header" style={styles.title}>{tr("share.title")}</Text>
      {entry && (
        <View
          ref={cardRef}
          collapsable={false}
          testID="share-card"
          accessible
          accessibilityLabel={[text, meta, showName && baby?.name].filter(Boolean).join(", ")}
          style={[styles.card, { width: cardW, height: cardW * 1.25 }]}
        >
          {photo && (
            <Image
              source={{ uri: photoUri(photo) }}
              contentFit="cover"
              style={styles.photo}
              onLoad={() => setPhotoReady(true)}
              onError={() => setPhotoFailed(true)}
            />
          )}
          <View style={[styles.body, { padding: 20 * scale, gap: 8 * scale }]}>
            <View style={[styles.textBlock, !photo && styles.textCenter, { gap: 6 * scale }]}>
              <Text numberOfLines={photo ? 2 : 8} style={[styles.note, { fontSize: (photo ? 20 : 28) * scale, lineHeight: (photo ? 26 : 38) * scale }]}>{text}</Text>
              <Text style={[styles.meta, { fontSize: 14 * scale, lineHeight: 19 * scale }]}>{meta}</Text>
            </View>
            <View style={styles.foot}>
              <Text numberOfLines={1} style={[styles.name, { fontSize: 16 * scale }]}>{showName ? baby?.name : ""}</Text>
              <Text style={[styles.mark, { fontSize: 12 * scale }]}>{tr("share.mark")}</Text>
            </View>
          </View>
        </View>
      )}
      <Row label={tr("share.name")}>
        <Switch testID="share-name" accessibilityLabel={tr("share.name")} value={showName} onValueChange={setShowName} />
      </Row>
      <Row label={tr("share.age")}>
        <Switch testID="share-age" accessibilityLabel={tr("share.age")} value={showAge} onValueChange={setShowAge} />
      </Row>
      {!!error && <Hint>{error}</Hint>}
      <Button testID="share-go" loading={busy} icon="share" label={tr("share.go")} accessibilityLabel={tr("share.go")} disabled={!entry || busy || (!!photo && !photoReady)} onPress={share} />
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  content: { paddingHorizontal: 20, gap: 16, alignItems: "stretch" },
  back: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" },
  title: { ...type.title, color: t.text },
  card: { alignSelf: "center", backgroundColor: t.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: t.border, overflow: "hidden" },
  photo: { flex: 1.5 },
  body: { flex: 1 },
  textBlock: { flex: 1 },
  textCenter: { justifyContent: "center" },
  note: { fontFamily: FONT, fontWeight: "600", color: t.text },
  meta: { fontFamily: FONT, color: t.textMuted, fontVariant: ["tabular-nums"] },
  foot: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", gap: 8 },
  name: { flexShrink: 1, fontFamily: FONT, fontWeight: "700", color: t.text },
  mark: { fontFamily: FONT, color: t.textSubtle, fontWeight: "600" },
}));
