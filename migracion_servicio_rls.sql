-- Etapa 4/5: los clientes pueden ver el personal de sus servicios y las respuestas de sus evaluaciones.
-- Las subconsultas respetan RLS de la tabla padre: solo ve filas cuyo padre ya puede ver.

drop policy if exists "cliente ve personal de sus servicios" on servicio_personal;
create policy "cliente ve personal de sus servicios" on servicio_personal
  for select
  using (exists (select 1 from servicios s where s.id = servicio_personal.servicio_id));

drop policy if exists "cliente ve respuestas de sus evaluaciones" on evaluacion_respuestas;
create policy "cliente ve respuestas de sus evaluaciones" on evaluacion_respuestas
  for select
  using (exists (select 1 from evaluaciones e where e.id = evaluacion_respuestas.evaluacion_id));
