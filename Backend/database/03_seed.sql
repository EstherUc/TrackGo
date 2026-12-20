-- ============================================================
-- TRACKGO · DATOS DE PRUEBA
-- PostgreSQL
--
-- Requisitos:
--   1. Haber ejecutado previamente el script de creación del esquema.
--   2. Haber cargado la tabla public.locations con los municipios.
--   3. Tener permiso para habilitar la extensión pgcrypto.
--
-- Contraseña común de las cuentas de demostración:
--   TrackGoDemo2027!
--
-- La contraseña se almacena como hash bcrypt mediante pgcrypto.
-- El script es repetible: no duplica usuarios, viajes ni reservas
-- si se ejecuta de nuevo con los mismos datos.
-- ============================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------
-- 1. USERS
-- ------------------------------------------------------------
-- Primero se crea el administrador, necesario para verified_by.

INSERT INTO public.users
    (name, company_name, email, password_hash, role, verification_status, verified_by)
VALUES
    (
        'Administrador TrackGo',
        NULL,
        'admin@trackgo.demo',
        crypt('TrackGoDemo2027!', gen_salt('bf', 12)),
        'admin',
        NULL,
        NULL
    )
ON CONFLICT (email) DO NOTHING;

-- Transportistas de demostración.
-- Se insertan inicialmente con verified_by NULL y después se
-- actualiza la referencia al administrador.

INSERT INTO public.users
    (name, company_name, email, password_hash, role, verification_status, verified_by)
VALUES
    (
        'Laura Martín',
        'Transportes Martín',
        'laura.martin@trackgo.demo',
        crypt('TrackGoDemo2027!', gen_salt('bf', 12)),
        'carrier',
        'verified',
        NULL
    ),
    (
        'Javier Ruiz',
        'Logística Ruiz',
        'javier.ruiz@trackgo.demo',
        crypt('TrackGoDemo2027!', gen_salt('bf', 12)),
        'carrier',
        'verified',
        NULL
    ),
    (
        'Marta López',
        'Marta López',
        'marta.lopez@trackgo.demo',
        crypt('TrackGoDemo2027!', gen_salt('bf', 12)),
        'carrier',
        'pending',
        NULL
    )
ON CONFLICT (email) DO NOTHING;

UPDATE public.users
SET verified_by = (
    SELECT id
    FROM public.users
    WHERE email = 'admin@trackgo.demo'
)
WHERE email IN ('laura.martin@trackgo.demo', 'javier.ruiz@trackgo.demo')
  AND role = 'carrier'
  AND verification_status = 'verified';

-- Clientes de demostración.

INSERT INTO public.users
    (name, company_name, email, password_hash, role, verification_status, verified_by)
VALUES
    (
        'Carlos Pérez',
        'Comercial Pérez',
        'carlos.perez@trackgo.demo',
        crypt('TrackGoDemo2027!', gen_salt('bf', 12)),
        'client',
        NULL,
        NULL
    ),
    (
        'Ana García',
        'Talleres García',
        'ana.garcia@trackgo.demo',
        crypt('TrackGoDemo2027!', gen_salt('bf', 12)),
        'client',
        NULL,
        NULL
    ),
    (
        'David Sánchez',
        'Distribuciones Sánchez',
        'david.sanchez@trackgo.demo',
        crypt('TrackGoDemo2027!', gen_salt('bf', 12)),
        'client',
        NULL,
        NULL
    )
ON CONFLICT (email) DO NOTHING;


-- ------------------------------------------------------------
-- 2. TRIPS
-- ------------------------------------------------------------
-- Los municipios se localizan por su código INE:
-- Bilbao       48020
-- Madrid       28079
-- Barcelona    08019
-- Vitoria-Gasteiz 01059
-- Donostia-San Sebastián 20069
-- Zaragoza     50297
--
-- Las fechas son futuras respecto a diciembre de 2026.
-- capacity_l: litros. capacity_g: gramos.
-- Los precios se expresan en céntimos de euro por m³.
-- min_price_cents: importe mínimo en céntimos.

DO $$
DECLARE
    v_carrier_laura INTEGER;
    v_carrier_javier INTEGER;
    v_bilbao INTEGER;
    v_madrid INTEGER;
    v_barcelona INTEGER;
    v_vitoria INTEGER;
    v_donostia INTEGER;
    v_zaragoza INTEGER;
BEGIN
    SELECT id INTO v_carrier_laura
    FROM public.users WHERE email = 'laura.martin@trackgo.demo';

    SELECT id INTO v_carrier_javier
    FROM public.users WHERE email = 'javier.ruiz@trackgo.demo';

    SELECT id INTO v_bilbao FROM public.locations WHERE ine_code = '48020';
    SELECT id INTO v_madrid FROM public.locations WHERE ine_code = '28079';
    SELECT id INTO v_barcelona FROM public.locations WHERE ine_code = '08019';
    SELECT id INTO v_vitoria FROM public.locations WHERE ine_code = '01059';
    SELECT id INTO v_donostia FROM public.locations WHERE ine_code = '20069';
    SELECT id INTO v_zaragoza FROM public.locations WHERE ine_code = '50297';

    IF v_carrier_laura IS NULL OR v_carrier_javier IS NULL THEN
        RAISE EXCEPTION 'No se han encontrado los transportistas de demostración.';
    END IF;

    IF v_bilbao IS NULL OR v_madrid IS NULL OR v_barcelona IS NULL
       OR v_vitoria IS NULL OR v_donostia IS NULL OR v_zaragoza IS NULL THEN
        RAISE EXCEPTION 'Falta algún municipio requerido en public.locations. Comprueba los códigos INE.';
    END IF;

    -- Viaje 1: Bilbao -> Madrid.
    IF NOT EXISTS (
        SELECT 1 FROM public.trips
        WHERE carrier_id = v_carrier_laura
          AND origin_id = v_bilbao
          AND destination_id = v_madrid
          AND departure_at = TIMESTAMPTZ '2027-01-12 08:00:00+01'
    ) THEN
        INSERT INTO public.trips (
            carrier_id, origin_id, destination_id,
            pickup_point, delivery_point,
            departure_at, arrival_at,
            capacity_l, capacity_g,
            price_per_m3_cents, min_price_cents,
            status
        ) VALUES (
            v_carrier_laura, v_bilbao, v_madrid,
            'Polígono Industrial de Bolueta, Bilbao',
            'Centro logístico de Villaverde, Madrid',
            TIMESTAMPTZ '2027-01-12 08:00:00+01',
            TIMESTAMPTZ '2027-01-12 13:30:00+01',
            2500, 1200000,
            3500, 1500,
            'published'
        );
    END IF;

    -- Viaje 2: Vitoria-Gasteiz -> Barcelona.
    IF NOT EXISTS (
        SELECT 1 FROM public.trips
        WHERE carrier_id = v_carrier_javier
          AND origin_id = v_vitoria
          AND destination_id = v_barcelona
          AND departure_at = TIMESTAMPTZ '2027-01-14 07:30:00+01'
    ) THEN
        INSERT INTO public.trips (
            carrier_id, origin_id, destination_id,
            pickup_point, delivery_point,
            departure_at, arrival_at,
            capacity_l, capacity_g,
            price_per_m3_cents, min_price_cents,
            status
        ) VALUES (
            v_carrier_javier, v_vitoria, v_barcelona,
            'Centro de transporte de Jundiz, Vitoria-Gasteiz',
            'Zona Franca, Barcelona',
            TIMESTAMPTZ '2027-01-14 07:30:00+01',
            TIMESTAMPTZ '2027-01-14 14:30:00+01',
            4000, 2000000,
            3000, 2000,
            'published'
        );
    END IF;

    -- Viaje 3: Donostia -> Zaragoza.
    IF NOT EXISTS (
        SELECT 1 FROM public.trips
        WHERE carrier_id = v_carrier_laura
          AND origin_id = v_donostia
          AND destination_id = v_zaragoza
          AND departure_at = TIMESTAMPTZ '2027-01-16 09:00:00+01'
    ) THEN
        INSERT INTO public.trips (
            carrier_id, origin_id, destination_id,
            pickup_point, delivery_point,
            departure_at, arrival_at,
            capacity_l, capacity_g,
            price_per_m3_cents, min_price_cents,
            status
        ) VALUES (
            v_carrier_laura, v_donostia, v_zaragoza,
            'Polígono 27, Donostia-San Sebastián',
            'Plataforma logística PLAZA, Zaragoza',
            TIMESTAMPTZ '2027-01-16 09:00:00+01',
            TIMESTAMPTZ '2027-01-16 13:00:00+01',
            1800, 900000,
            2800, 1200,
            'published'
        );
    END IF;
END $$;


-- ------------------------------------------------------------
-- 3. BOOKINGS
-- ------------------------------------------------------------
-- Los precios de ejemplo ya están calculados y guardados en
-- céntimos. No se recalculan al consultar la reserva.
--
-- Para el viaje 1:
--   500 L a 35 €/m³ = 17,50 €; supera el mínimo de 15 €.
--   300 L a 35 €/m³ = 10,50 €; se aplica el mínimo de 15 €.
--
-- Para el viaje 2:
--   750 L a 30 €/m³ = 22,50 €; supera el mínimo de 20 €.

DO $$
DECLARE
    v_trip_bilbao_madrid INTEGER;
    v_trip_vitoria_barcelona INTEGER;
    v_trip_donostia_zaragoza INTEGER;
    v_client_carlos INTEGER;
    v_client_ana INTEGER;
    v_client_david INTEGER;
BEGIN
    SELECT t.id INTO v_trip_bilbao_madrid
    FROM public.trips t
    JOIN public.users u ON u.id = t.carrier_id
    JOIN public.locations o ON o.id = t.origin_id
    JOIN public.locations d ON d.id = t.destination_id
    WHERE u.email = 'laura.martin@trackgo.demo'
      AND o.ine_code = '48020'
      AND d.ine_code = '28079'
      AND t.departure_at = TIMESTAMPTZ '2027-01-12 08:00:00+01';

    SELECT t.id INTO v_trip_vitoria_barcelona
    FROM public.trips t
    JOIN public.users u ON u.id = t.carrier_id
    JOIN public.locations o ON o.id = t.origin_id
    JOIN public.locations d ON d.id = t.destination_id
    WHERE u.email = 'javier.ruiz@trackgo.demo'
      AND o.ine_code = '01059'
      AND d.ine_code = '08019'
      AND t.departure_at = TIMESTAMPTZ '2027-01-14 07:30:00+01';

    SELECT t.id INTO v_trip_donostia_zaragoza
    FROM public.trips t
    JOIN public.users u ON u.id = t.carrier_id
    JOIN public.locations o ON o.id = t.origin_id
    JOIN public.locations d ON d.id = t.destination_id
    WHERE u.email = 'laura.martin@trackgo.demo'
      AND o.ine_code = '20069'
      AND d.ine_code = '50297'
      AND t.departure_at = TIMESTAMPTZ '2027-01-16 09:00:00+01';

    SELECT id INTO v_client_carlos
    FROM public.users WHERE email = 'carlos.perez@trackgo.demo';

    SELECT id INTO v_client_ana
    FROM public.users WHERE email = 'ana.garcia@trackgo.demo';

    SELECT id INTO v_client_david
    FROM public.users WHERE email = 'david.sanchez@trackgo.demo';

    IF v_trip_bilbao_madrid IS NULL
       OR v_trip_vitoria_barcelona IS NULL
       OR v_trip_donostia_zaragoza IS NULL
       OR v_client_carlos IS NULL
       OR v_client_ana IS NULL
       OR v_client_david IS NULL THEN
        RAISE EXCEPTION 'No se han podido localizar los viajes o clientes para crear las reservas.';
    END IF;

    -- Reserva confirmada: ocupa capacidad del viaje.
    IF NOT EXISTS (
        SELECT 1 FROM public.bookings
        WHERE trip_id = v_trip_bilbao_madrid
          AND client_id = v_client_carlos
          AND cargo_description = 'Material informático embalado'
    ) THEN
        INSERT INTO public.bookings (
            trip_id, client_id, cargo_description,
            volume_l, weight_g, total_price_cents, status
        ) VALUES (
            v_trip_bilbao_madrid, v_client_carlos,
            'Material informático embalado',
            500, 180000, 1750, 'confirmed'
        );
    END IF;

    -- Reserva pendiente: todavía no ocupa capacidad.
    IF NOT EXISTS (
        SELECT 1 FROM public.bookings
        WHERE trip_id = v_trip_bilbao_madrid
          AND client_id = v_client_ana
          AND cargo_description = 'Cajas de material de oficina'
    ) THEN
        INSERT INTO public.bookings (
            trip_id, client_id, cargo_description,
            volume_l, weight_g, total_price_cents, status
        ) VALUES (
            v_trip_bilbao_madrid, v_client_ana,
            'Cajas de material de oficina',
            300, 90000, 1500, 'pending'
        );
    END IF;

    -- Reserva confirmada en el segundo viaje.
    IF NOT EXISTS (
        SELECT 1 FROM public.bookings
        WHERE trip_id = v_trip_vitoria_barcelona
          AND client_id = v_client_david
          AND cargo_description = 'Repuestos para maquinaria'
    ) THEN
        INSERT INTO public.bookings (
            trip_id, client_id, cargo_description,
            volume_l, weight_g, total_price_cents, status
        ) VALUES (
            v_trip_vitoria_barcelona, v_client_david,
            'Repuestos para maquinaria',
            750, 320000, 2250, 'confirmed'
        );
    END IF;

    -- Reserva rechazada: no ocupa capacidad.
    IF NOT EXISTS (
        SELECT 1 FROM public.bookings
        WHERE trip_id = v_trip_donostia_zaragoza
          AND client_id = v_client_ana
          AND cargo_description = 'Mobiliario de exposición'
    ) THEN
        INSERT INTO public.bookings (
            trip_id, client_id, cargo_description,
            volume_l, weight_g, total_price_cents, status
        ) VALUES (
            v_trip_donostia_zaragoza, v_client_ana,
            'Mobiliario de exposición',
            600, 250000, 1680, 'rejected'
        );
    END IF;
END $$;

COMMIT;


-- ------------------------------------------------------------
-- 4. RESUMEN DE LOS DATOS CREADOS
-- ------------------------------------------------------------

SELECT role, COUNT(*) AS total
FROM public.users
WHERE email LIKE '%@trackgo.demo'
GROUP BY role
ORDER BY role;

SELECT status, COUNT(*) AS total
FROM public.trips
GROUP BY status
ORDER BY status;

SELECT status, COUNT(*) AS total
FROM public.bookings
GROUP BY status
ORDER BY status;

-- Cuentas de demostración:
-- admin@trackgo.demo
-- laura.martin@trackgo.demo
-- javier.ruiz@trackgo.demo
-- marta.lopez@trackgo.demo
-- carlos.perez@trackgo.demo
-- ana.garcia@trackgo.demo
-- david.sanchez@trackgo.demo
--
-- Contraseña común: TrackGoDemo2027!
