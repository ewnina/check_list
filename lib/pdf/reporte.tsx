import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { fechaCorta } from "@/lib/fumi";
import { EMPRESA } from "./empresa";

const GRIS = "#6c757d";
const BORDE = "#b8bec4";
const TURNOS: Record<string, string> = { dia: "Día", noche: "Noche" };

const e = StyleSheet.create({
  pagina: { padding: 28, fontSize: 8.5, fontFamily: "Helvetica", color: "#212529" },
  encabezado: { flexDirection: "row", alignItems: "center", marginBottom: 12, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: BORDE },
  logo: { width: 52, marginRight: 10 },
  titulo: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  muted: { color: GRIS },
  seccion: { fontSize: 10.5, fontFamily: "Helvetica-Bold", marginTop: 12, marginBottom: 5 },
  dato: { flexDirection: "row", marginBottom: 2 },
  datoEt: { width: 150, fontFamily: "Helvetica-Bold" },
  datoVal: { flex: 1 },
  fila: { flexDirection: "row", borderLeftWidth: 1, borderBottomWidth: 1, borderColor: BORDE },
  cab: { backgroundColor: "#eef1f5", fontFamily: "Helvetica-Bold" },
  celda: { padding: 3, borderRightWidth: 1, borderColor: BORDE },
  foto: { width: 52, height: 52, margin: 1, objectFit: "cover" },
  firma: { height: 50, alignSelf: "flex-start", marginTop: 4, borderWidth: 1, borderColor: BORDE },
  pie: { position: "absolute", bottom: 14, left: 28, right: 28, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: GRIS },
});

const COLS = [
  { t: "No.", w: "4%" },
  { t: "Área observada", w: "10%" },
  { t: "Fecha servicio", w: "8%" },
  { t: "Turno", w: "6%" },
  { t: "Hallazgos detectados durante el servicio técnico", w: "20%" },
  { t: "Evidencia (imágenes)", w: "20%" },
  { t: "Recomendaciones técnicas inmediatas", w: "16%" },
  { t: "Supervisor técnico", w: "8%" },
  { t: "Personal receptor del servicio", w: "8%" },
];

export type DatosReporte = {
  s: any;
  personal: any[];
  visitas: any[];
  nombres: Map<string, string>;
  imagenes: Map<string, Buffer>;
};

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <View style={e.dato}>
      <Text style={e.datoEt}>{etiqueta}:</Text>
      <Text style={e.datoVal}>{valor}</Text>
    </View>
  );
}

export function ReportePDF({ datos, logo }: { datos: DatosReporte; logo: Buffer | null }) {
  const { s, personal, visitas, nombres, imagenes } = datos;
  const sol = { id: (s as any).solicitud_id, clientes: (s as any).clientes };
  const sede = s.sedes;

  const personas = (funcion: string) =>
    personal
      .filter((p) => p.funcion === funcion)
      .map((p) => nombres.get(p.perfil_id) ?? "—")
      .join(", ") || "—";

  const filas = visitas.flatMap((v) => (v.hallazgos ?? []).map((h: any) => ({ v, h })));
  const aplicaciones = visitas.flatMap((v) => (v.aplicaciones ?? []).map((a: any) => ({ v, a })));
  const firma = s.receptor_firma_url ? imagenes.get(s.receptor_firma_url) : null;

  return (
    <Document title={`Reporte de visita - Servicio ${s.id}`} author={EMPRESA.nombre}>
      <Page size="A4" orientation="landscape" style={e.pagina}>
        <View style={e.encabezado}>
          {logo && <Image src={logo} style={e.logo} />}
          <View>
            <Text style={e.titulo}>Reporte de visita control de plagas Cleanerfumi</Text>
            <Text style={e.muted}>Servicio #{s.id}</Text>
          </View>
        </View>

        <Text style={[e.seccion, { marginTop: 0 }]}>Información general</Text>
        <Dato etiqueta="Cliente" valor={sol?.clientes?.nombre ?? "—"} />
        <Dato etiqueta="Departamento" valor={sede?.nombre ?? "—"} />
        <Dato etiqueta="Personal receptor del servicio" valor={s.receptor_nombre ?? "—"} />
        <Dato etiqueta="Supervisores técnicos" valor={personas("supervisor")} />
        <Dato etiqueta="Técnico aplicador" valor={personas("aplicador")} />
        <Dato
          etiqueta="Fecha(s) del servicio"
          valor={visitas.length ? visitas.map((v) => `${fechaCorta(v.fecha)} (${TURNOS[v.turno]})`).join(" · ") : "—"}
        />
        <Dato etiqueta="Frecuencia" valor={s.frecuencia ?? "—"} />
        <Dato etiqueta="Ubicación" valor={[sede?.nombre, sede?.direccion].filter(Boolean).join(" — ") || "—"} />

        <Text style={e.seccion}>Informe de servicios de control de plagas</Text>
        <View style={[e.fila, e.cab, { borderTopWidth: 1 }]} fixed>
          {COLS.map((c) => (
            <Text key={c.t} style={[e.celda, { width: c.w }]}>{c.t}</Text>
          ))}
        </View>
        {filas.map(({ v, h }, i) => (
          <View key={h.id} style={e.fila} wrap={false}>
            <Text style={[e.celda, { width: COLS[0].w }]}>{i + 1}</Text>
            <Text style={[e.celda, { width: COLS[1].w }]}>{h.areas?.nombre ?? "—"}</Text>
            <Text style={[e.celda, { width: COLS[2].w }]}>{fechaCorta(v.fecha)}</Text>
            <Text style={[e.celda, { width: COLS[3].w }]}>{TURNOS[v.turno]}</Text>
            <Text style={[e.celda, { width: COLS[4].w }]}>{h.hallazgo}</Text>
            <View style={[e.celda, { width: COLS[5].w, flexDirection: "row", flexWrap: "wrap" }]}>
              {(h.hallazgo_fotos ?? []).map((f: any) => {
                const img = imagenes.get(f.storage_path);
                return img ? <Image key={f.id} src={img} style={e.foto} /> : null;
              })}
            </View>
            <Text style={[e.celda, { width: COLS[6].w }]}>{h.recomendacion ?? "—"}</Text>
            <Text style={[e.celda, { width: COLS[7].w }]}>
              {h.supervisor_id ? (nombres.get(h.supervisor_id) ?? "—") : "—"}
            </Text>
            <Text style={[e.celda, { width: COLS[8].w }]}>{h.receptor_nombre ?? "—"}</Text>
          </View>
        ))}
        {!filas.length && (
          <View style={e.fila}>
            <Text style={[e.celda, { width: "100%", textAlign: "center", color: GRIS }]}>
              No se registraron hallazgos en este servicio.
            </Text>
          </View>
        )}

        {aplicaciones.length > 0 && (
          <>
            <Text style={e.seccion}>Productos aplicados</Text>
            <View style={[e.fila, e.cab, { borderTopWidth: 1 }]}>
              {["Fecha", "Producto", "Ingrediente activo", "Dosis", "Plaga objetivo", "Método", "Área"].map((t) => (
                <Text key={t} style={[e.celda, { width: "14.28%" }]}>{t}</Text>
              ))}
            </View>
            {aplicaciones.map(({ v, a }) => (
              <View key={a.id} style={e.fila} wrap={false}>
                {[
                  fechaCorta(v.fecha),
                  a.producto,
                  a.ingrediente_activo ?? "—",
                  a.dosis ?? "—",
                  a.plaga_objetivo ?? "—",
                  a.metodo ?? "—",
                  a.areas?.nombre ?? "—",
                ].map((t, i) => (
                  <Text key={i} style={[e.celda, { width: "14.28%" }]}>{t}</Text>
                ))}
              </View>
            ))}
          </>
        )}

        <View wrap={false}>
          <Text style={e.seccion}>Conformidad del receptor del servicio</Text>
          {firma && <Image src={firma} style={e.firma} />}
          <Text style={{ marginTop: 3 }}>{s.receptor_nombre ?? "—"}</Text>
        </View>

        <View style={e.pie} fixed>
          <Text>{EMPRESA.nombre} · {EMPRESA.web}</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
