(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LiquiCalculator = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CONSTANTS = {
    YEAR: 2026,
    SALARIO_MINIMO_GENERAL_2026: 315.04,
    SALARIO_MINIMO_FRONTERA_2026: 440.87,
    UMA_DIARIA_2026: 117.31,
    DIAS_INDEMNIZACION_CONSTITUCIONAL: 90.0,
    DIAS_POR_ANO_ART_50: 20.0,
    DIAS_PRIMA_ANTIGUEDAD_POR_ANO: 12.0,
    ANOS_MINIMOS_PRIMA_RENUNCIA: 15.0,
    DIAS_AGUINALDO_LEY: 15.0,
    PRIMA_VACACIONAL_PORCENTAJE_LEY: 25.0,
    EXENCION_AGUINALDO_UMAS: 30.0,
    EXENCION_PRIMA_VACACIONAL_UMAS: 15.0,
    EXENCION_SEPARACION_UMAS_POR_ANO: 90.0,
    MONTHLY_ISR_TABLE_2026: [
      { lower: 0.01, upper: 844.59, fixed: 0.0, rate: 1.92 },
      { lower: 844.60, upper: 7168.51, fixed: 16.22, rate: 6.40 },
      { lower: 7168.52, upper: 12598.02, fixed: 420.95, rate: 10.88 },
      { lower: 12598.03, upper: 14644.64, fixed: 1011.68, rate: 16.00 },
      { lower: 14644.65, upper: 17533.64, fixed: 1339.14, rate: 17.92 },
      { lower: 17533.65, upper: 35362.83, fixed: 1856.84, rate: 21.36 },
      { lower: 35362.84, upper: 55736.68, fixed: 5665.16, rate: 23.52 },
      { lower: 55736.69, upper: 106410.50, fixed: 10457.09, rate: 30.00 },
      { lower: 106410.51, upper: 141880.66, fixed: 25659.23, rate: 32.00 },
      { lower: 141880.67, upper: 425641.99, fixed: 37009.69, rate: 34.00 },
      { lower: 425642.00, upper: Number.MAX_SAFE_INTEGER, fixed: 133488.54, rate: 35.00 }
    ]
  };

  const TERMINATION_TYPES = {
    LIQUIDACION: {
      id: 'LIQUIDACION',
      shortTitle: 'Liquidación',
      fullTitle: 'Liquidación por Despido Injustificado',
      subtitle: '3 meses de SDI + Prima de antigüedad + Finiquito',
      legalReference: 'Arts. 48, 89 y 162 LFT'
    },
    LIQUIDACION_20_DIAS: {
      id: 'LIQUIDACION_20_DIAS',
      shortTitle: 'Liq. + 20 días',
      fullTitle: 'Liquidación con 20 Días por Año',
      subtitle: 'Despido sin reinstalación o rescisión imputable al patrón',
      legalReference: 'Arts. 48, 50 Fracc. II, 51 y 162 LFT'
    },
    FINIQUITO: {
      id: 'FINIQUITO',
      shortTitle: 'Finiquito',
      fullTitle: 'Finiquito por Renuncia Voluntaria',
      subtitle: 'Prestaciones proporcionales (prima de antigüedad solo con 15+ años)',
      legalReference: 'Arts. 53 Fracc. I, 76, 80, 87 y 162 LFT'
    }
  };

  const SALARY_ZONES = {
    GENERAL: { id: 'GENERAL', label: 'Zona General', dailyMinimumWage: CONSTANTS.SALARIO_MINIMO_GENERAL_2026 },
    NORTHERN_BORDER: { id: 'NORTHERN_BORDER', label: 'Frontera Norte (ZLFN)', dailyMinimumWage: CONSTANTS.SALARIO_MINIMO_FRONTERA_2026 }
  };

  function round2(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  function fmtMoney(value) {
    return '$' + Number(value).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function fmtDec(value) {
    const r = round2(value);
    return Number.isInteger(r) ? String(r) : r.toFixed(2);
  }

  function legalVacationDaysForYear(serviceYear) {
    const year = Math.max(1, Math.floor(serviceYear));
    if (year === 1) return 12;
    if (year === 2) return 14;
    if (year === 3) return 16;
    if (year === 4) return 18;
    if (year === 5) return 20;
    return 22 + Math.floor((year - 6) / 5) * 2;
  }

  function calculateMonthlyIsr2026(taxableIncome) {
    if (taxableIncome <= 0) return 0;
    let bracket = CONSTANTS.MONTHLY_ISR_TABLE_2026[0];
    for (const b of CONSTANTS.MONTHLY_ISR_TABLE_2026) {
      if (taxableIncome >= b.lower) bracket = b;
    }
    const excess = Math.max(0, taxableIncome - bracket.lower);
    return bracket.fixed + excess * (bracket.rate / 100.0);
  }

  // Utilidades de fecha UTC puras (sin bugs de zona horaria ni horario de verano)
  function parseIsoDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }

  function toIsoDate(date) {
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, '0');
    const d = String(date.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function addDays(date, days) {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days));
  }

  function daysInMonth(year, month1Based) {
    return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
  }

  function addYears(date, years) {
    const targetYear = date.getUTCFullYear() + years;
    const month = date.getUTCMonth() + 1;
    const day = Math.min(date.getUTCDate(), daysInMonth(targetYear, month));
    return new Date(Date.UTC(targetYear, month - 1, day));
  }

  function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  }

  function daysBetween(startDate, endDate) {
    const MS_PER_DAY = 86400000;
    return Math.round((endDate.getTime() - startDate.getTime()) / MS_PER_DAY);
  }

  /**
   * Equivalente exacto a java.time.Period.between(start, endExclusive)
   */
  function periodBetween(startDate, endDateExclusive) {
    let years = endDateExclusive.getUTCFullYear() - startDate.getUTCFullYear();
    let months = endDateExclusive.getUTCMonth() - startDate.getUTCMonth();
    let days = endDateExclusive.getUTCDate() - startDate.getUTCDate();

    if (days < 0) {
      months -= 1;
      const prevMonthYear = endDateExclusive.getUTCMonth() === 0
        ? endDateExclusive.getUTCFullYear() - 1
        : endDateExclusive.getUTCFullYear();
      const prevMonth1Based = endDateExclusive.getUTCMonth() === 0 ? 12 : endDateExclusive.getUTCMonth();
      days += daysInMonth(prevMonthYear, prevMonth1Based);
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    return { years, months, days };
  }

  function previewSeniority(startDateIso, endDateIso) {
    const startDate = parseIsoDate(startDateIso);
    const endDate = parseIsoDate(endDateIso);
    if (endDate.getTime() < startDate.getTime()) return null;
    const endExclusive = addDays(endDate, 1);
    const p = periodBetween(startDate, endExclusive);
    const lastAnniv = addYears(startDate, p.years);
    const extraDays = daysBetween(lastAnniv, endExclusive);
    const currentServiceYear = extraDays > 0 ? p.years + 1 : Math.max(1, p.years);
    return {
      years: p.years,
      months: p.months,
      days: p.days,
      legalVacationDays: legalVacationDaysForYear(currentServiceYear)
    };
  }

  function calculate(input) {
    const startDate = parseIsoDate(input.startDateIso);
    const endDate = parseIsoDate(input.endDateIso);
    if (endDate.getTime() < startDate.getTime()) {
      throw new Error('La fecha de baja no puede ser anterior a la fecha de ingreso.');
    }
    if (!(input.salaryAmount > 0)) {
      throw new Error('El salario debe ser mayor a cero.');
    }

    const totalCalendarDays = daysBetween(startDate, endDate) + 1;
    const endDateExclusive = addDays(endDate, 1);
    const period = periodBetween(startDate, endDateExclusive);
    const serviceYears = period.years;
    const serviceMonths = period.months;
    const serviceDays = period.days;

    const lastAnniversary = addYears(startDate, serviceYears);
    const nextAnniversary = addYears(startDate, serviceYears + 1);
    const anniversaryYearLength = Math.max(365, daysBetween(lastAnniversary, nextAnniversary));
    const daysInCurrentAnniversaryYear = Math.min(
      anniversaryYearLength,
      Math.max(0, daysBetween(lastAnniversary, endDateExclusive))
    );
    const exactYears = serviceYears + (daysInCurrentAnniversaryYear / anniversaryYearLength);

    const currentServiceYear = daysInCurrentAnniversaryYear > 0
      ? serviceYears + 1
      : Math.max(1, serviceYears);
    const legalVacationDays = legalVacationDaysForYear(currentServiceYear);
    const annualVacationDaysUsed = Math.max(
      legalVacationDays,
      input.customAnnualVacationDays ? Number(input.customAnnualVacationDays) : legalVacationDays
    );

    const dailySalary = input.salaryPeriod === 'DAILY'
      ? input.salaryAmount
      : input.salaryAmount / 30.0;
    const lastMonthlyOrdinarySalary = input.salaryPeriod === 'DAILY'
      ? input.salaryAmount * 30.0
      : input.salaryAmount;

    const aguinaldoDays = Math.max(CONSTANTS.DIAS_AGUINALDO_LEY, Number(input.aguinaldoDays || 15));
    const primaVacacionalPct = Math.max(
      CONSTANTS.PRIMA_VACACIONAL_PORCENTAJE_LEY,
      Number(input.primaVacacionalPercent || 25)
    );
    const extraDailyIntegrable = Math.max(0, Number(input.extraDailyIntegrableBenefits || 0));

    const integrationFactor = 1.0 +
      (aguinaldoDays / 365.0) +
      ((annualVacationDaysUsed * (primaVacacionalPct / 100.0)) / 365.0);
    const integratedDailySalary = (dailySalary * integrationFactor) + extraDailyIntegrable;

    const zoneObj = SALARY_ZONES[input.salaryZone] || SALARY_ZONES.GENERAL;
    const minimumWage = zoneObj.dailyMinimumWage;
    const seniorityCapDaily = minimumWage * 2.0;

    const concepts = [];
    let indemnizacionConstitucional = 0;
    let indemnizacion20Dias = 0;
    let primaAntiguedad = 0;

    if (input.terminationType === 'LIQUIDACION' || input.terminationType === 'LIQUIDACION_20_DIAS') {
      indemnizacionConstitucional = round2(
        CONSTANTS.DIAS_INDEMNIZACION_CONSTITUCIONAL * integratedDailySalary
      );
      concepts.push({
        id: 'indemnizacion_constitucional',
        title: 'Indemnización Constitucional (3 meses)',
        amount: indemnizacionConstitucional,
        legalBasis: 'Art. 48 y Art. 89 LFT',
        formula: `90 días × SDI (${fmtMoney(integratedDailySalary)})`,
        explanation: 'Equivalente a 3 meses (90 días) de Salario Diario Integrado por despido injustificado.',
        category: 'SEPARATION',
        isApplicable: true
      });
    }

    if (input.terminationType === 'LIQUIDACION_20_DIAS') {
      indemnizacion20Dias = round2(
        exactYears * CONSTANTS.DIAS_POR_ANO_ART_50 * integratedDailySalary
      );
      concepts.push({
        id: 'indemnizacion_20_dias',
        title: 'Indemnización de 20 Días por Año',
        amount: indemnizacion20Dias,
        legalBasis: 'Art. 50 Fracc. II y Art. 52 LFT',
        formula: `${fmtDec(exactYears)} años × 20 días × SDI (${fmtMoney(integratedDailySalary)})`,
        explanation: 'Aplica cuando el patrón se niega a la reinstalación o en rescisión imputable al patrón.',
        category: 'SEPARATION',
        isApplicable: true
      });
    }

    // Prima de Antigüedad (Art. 162 y 486 LFT)
    const seniorityDailyBase = Math.min(dailySalary, seniorityCapDaily);
    const qualifiesForSeniority = input.terminationType === 'FINIQUITO'
      ? exactYears >= CONSTANTS.ANOS_MINIMOS_PRIMA_RENUNCIA
      : true;

    if (qualifiesForSeniority) {
      primaAntiguedad = round2(
        exactYears * CONSTANTS.DIAS_PRIMA_ANTIGUEDAD_POR_ANO * seniorityDailyBase
      );
      const capNote = dailySalary > seniorityCapDaily
        ? `Salario topado a 2× SM (${fmtMoney(seniorityCapDaily)}/día).`
        : `Calculada con tu salario diario (${fmtMoney(dailySalary)}/día), sin exceder el tope de 2× SM.`;
      concepts.push({
        id: 'prima_antiguedad',
        title: 'Prima de Antigüedad',
        amount: primaAntiguedad,
        legalBasis: 'Art. 162 y Art. 486 LFT',
        formula: `${fmtDec(exactYears)} años × 12 días × ${fmtMoney(seniorityDailyBase)}`,
        explanation: `12 días de salario por cada año de servicio. ${capNote}`,
        category: 'SEPARATION',
        isApplicable: true
      });
    } else {
      concepts.push({
        id: 'prima_antiguedad',
        title: 'Prima de Antigüedad',
        amount: 0,
        legalBasis: 'Art. 162 Fracc. III LFT',
        formula: 'Requiere 15 años o más en renuncia voluntaria',
        explanation: `En renuncia voluntaria solo se otorga a trabajadores con al menos 15 años de antigüedad (tienes ${fmtDec(exactYears)} años).`,
        category: 'SEPARATION',
        isApplicable: false
      });
    }

    // Conceptos de Finiquito
    const pendingSalaryDays = Math.max(0, Number(input.pendingSalaryDays || 0));
    const pendingSalariesAmount = round2(pendingSalaryDays * dailySalary);
    if (pendingSalaryDays > 0) {
      concepts.push({
        id: 'salarios_pendientes',
        title: 'Salarios Devengados Pendientes',
        amount: pendingSalariesAmount,
        legalBasis: 'Art. 82 y Art. 88 LFT',
        formula: `${fmtDec(pendingSalaryDays)} días × SD (${fmtMoney(dailySalary)})`,
        explanation: 'Días trabajados del último periodo que aún no han sido cubiertos.',
        category: 'FINIQUITO',
        isApplicable: true
      });
    }

    // Aguinaldo proporcional (Art. 87 LFT)
    const exitYear = endDate.getUTCFullYear();
    const startOfExitYear = new Date(Date.UTC(exitYear, 0, 1));
    const aguinaldoPeriodStart = startDate.getTime() > startOfExitYear.getTime() ? startDate : startOfExitYear;
    const daysWorkedInExitYear = daysBetween(aguinaldoPeriodStart, endDateExclusive);
    const exitYearLength = isLeapYear(exitYear) ? 366 : 365;
    const proportionalAguinaldoDays = (daysWorkedInExitYear / exitYearLength) * aguinaldoDays;
    const aguinaldoAmount = round2(proportionalAguinaldoDays * dailySalary);

    concepts.push({
      id: 'aguinaldo_proporcional',
      title: `Aguinaldo Proporcional (${exitYear})`,
      amount: aguinaldoAmount,
      legalBasis: 'Art. 87 LFT',
      formula: `(${daysWorkedInExitYear}/${exitYearLength} días) × ${fmtDec(aguinaldoDays)} días × SD (${fmtMoney(dailySalary)})`,
      explanation: `Parte proporcional de los ${fmtDec(aguinaldoDays)} días anuales de aguinaldo correspondientes al tiempo laborado en ${exitYear}.`,
      category: 'FINIQUITO',
      isApplicable: true
    });

    // Vacaciones (Art. 76 y 79 LFT)
    const pendingPrevVacDays = Math.max(0, Number(input.pendingPreviousVacationDays || 0));
    const proportionalVacDays = daysInCurrentAnniversaryYear > 0
      ? (daysInCurrentAnniversaryYear / anniversaryYearLength) * annualVacationDaysUsed
      : 0;
    const totalVacationDaysToPay = pendingPrevVacDays + proportionalVacDays;
    const vacationsAmount = round2(totalVacationDaysToPay * dailySalary);

    const vacFormula = pendingPrevVacDays > 0
      ? `(${fmtDec(pendingPrevVacDays)} pend. + ${fmtDec(proportionalVacDays)} prop.) días × SD (${fmtMoney(dailySalary)})`
      : `(${daysInCurrentAnniversaryYear}/${anniversaryYearLength} días) × ${annualVacationDaysUsed} días × SD (${fmtMoney(dailySalary)})`;
    let vacExplanation = `Con base en ${annualVacationDaysUsed} días anuales (mínimo de ley año ${currentServiceYear}: ${legalVacationDays} días, Art. 76 LFT).`;
    if (pendingPrevVacDays > 0) {
      vacExplanation += ` Incluye ${fmtDec(pendingPrevVacDays)} días no disfrutados de periodos anteriores.`;
    }
    concepts.push({
      id: 'vacaciones',
      title: pendingPrevVacDays > 0 ? 'Vacaciones Pendientes y Proporcionales' : 'Vacaciones Proporcionales',
      amount: vacationsAmount,
      legalBasis: 'Art. 76 y Art. 79 LFT',
      formula: vacFormula,
      explanation: vacExplanation,
      category: 'FINIQUITO',
      isApplicable: true
    });

    // Prima Vacacional (Art. 80 LFT)
    const primaVacacionalAmount = round2(vacationsAmount * (primaVacacionalPct / 100.0));
    concepts.push({
      id: 'prima_vacacional',
      title: `Prima Vacacional (${fmtDec(primaVacacionalPct)}%)`,
      amount: primaVacacionalAmount,
      legalBasis: 'Art. 80 LFT',
      formula: `${fmtMoney(vacationsAmount)} × ${fmtDec(primaVacacionalPct)}%`,
      explanation: 'Porcentaje adicional sobre el pago de vacaciones (mínimo de ley 25%).',
      category: 'FINIQUITO',
      isApplicable: true
    });

    // Bonos pendientes
    const pendingBonusesAmount = round2(Math.max(0, Number(input.pendingBonusesAmount || 0)));
    if (pendingBonusesAmount > 0) {
      concepts.push({
        id: 'bonos_pendientes',
        title: 'Bonos / Prestaciones Pendientes',
        amount: pendingBonusesAmount,
        legalBasis: 'Art. 84 LFT (Contrato)',
        formula: `Monto capturado: ${fmtMoney(pendingBonusesAmount)}`,
        explanation: 'Bonos, comisiones, fondo de ahorro o prestaciones contractuales pendientes de pago.',
        category: 'FINIQUITO',
        isApplicable: true
      });
    }

    const separationSubtotal = round2(indemnizacionConstitucional + indemnizacion20Dias + primaAntiguedad);
    const finiquitoSubtotal = round2(
      pendingSalariesAmount + aguinaldoAmount + vacationsAmount + primaVacacionalAmount + pendingBonusesAmount
    );
    const grossTotal = round2(separationSubtotal + finiquitoSubtotal);

    // ISR 2026 (Arts. 93, 95 y 96 LISR)
    const isrBreakdown = calculateIsr2026({
      includeIsr: input.includeIsrEstimate !== false,
      exactYears,
      separationSubtotal,
      pendingSalariesAmount,
      aguinaldoAmount,
      vacationsAmount,
      primaVacacionalAmount,
      pendingBonusesAmount,
      lastMonthlyOrdinarySalary
    });

    const netTotal = round2(Math.max(0, grossTotal - isrBreakdown.totalIsr));

    return {
      input: { ...input },
      serviceYears,
      serviceMonths,
      serviceDays,
      totalCalendarDays,
      exactYears,
      dailySalary: round2(dailySalary),
      integrationFactor,
      integratedDailySalary: round2(integratedDailySalary),
      annualVacationDaysUsed,
      legalVacationDaysForYear: legalVacationDays,
      minimumWageUsed: minimumWage,
      seniorityCapDaily: round2(seniorityCapDaily),
      concepts,
      separationSubtotal,
      finiquitoSubtotal,
      grossTotal,
      isrBreakdown,
      netTotal
    };
  }

  function calculateIsr2026(p) {
    const uma = CONSTANTS.UMA_DIARIA_2026;
    const wholeYears = Math.floor(p.exactYears);
    const fraction = p.exactYears - wholeYears;
    const serviceYearsForExemption = fraction > 0.5 ? wholeYears + 1 : wholeYears;

    const separationExemptLimit = round2(
      CONSTANTS.EXENCION_SEPARACION_UMAS_POR_ANO * uma * serviceYearsForExemption
    );
    const separationExemptAmount = round2(Math.min(p.separationSubtotal, separationExemptLimit));
    const separationTaxableAmount = round2(Math.max(0, p.separationSubtotal - separationExemptAmount));

    const aguinaldoExemptLimit = round2(CONSTANTS.EXENCION_AGUINALDO_UMAS * uma);
    const aguinaldoExemptAmount = round2(Math.min(p.aguinaldoAmount, aguinaldoExemptLimit));
    const aguinaldoTaxable = Math.max(0, p.aguinaldoAmount - aguinaldoExemptAmount);

    const primaVacExemptLimit = round2(CONSTANTS.EXENCION_PRIMA_VACACIONAL_UMAS * uma);
    const primaVacacionalExemptAmount = round2(Math.min(p.primaVacacionalAmount, primaVacExemptLimit));
    const primaVacTaxable = Math.max(0, p.primaVacacionalAmount - primaVacacionalExemptAmount);

    const ordinaryTaxableAmount = round2(
      p.pendingSalariesAmount + p.vacationsAmount + aguinaldoTaxable + primaVacTaxable + p.pendingBonusesAmount
    );

    const totalExempt = round2(separationExemptAmount + aguinaldoExemptAmount + primaVacacionalExemptAmount);
    const totalTaxable = round2(separationTaxableAmount + ordinaryTaxableAmount);

    if (!p.includeIsr) {
      return {
        included: false,
        serviceYearsForExemption,
        separationExemptLimit,
        separationExemptAmount,
        separationTaxableAmount,
        aguinaldoExemptAmount,
        primaVacacionalExemptAmount,
        ordinaryTaxableAmount,
        lastMonthlyOrdinarySalary: round2(p.lastMonthlyOrdinarySalary),
        effectiveRatePercent: 0,
        isrOrdinary: 0,
        isrSeparation: 0,
        totalExempt,
        totalTaxable,
        totalIsr: 0,
        methodNote: 'Retención de ISR omitida por configuración del usuario.'
      };
    }

    const isrOrdinaryBase = round2(calculateMonthlyIsr2026(ordinaryTaxableAmount));
    const isrLastMonthlySalary = calculateMonthlyIsr2026(p.lastMonthlyOrdinarySalary);
    const effectiveRate = p.lastMonthlyOrdinarySalary > 0
      ? isrLastMonthlySalary / p.lastMonthlyOrdinarySalary
      : 0;

    let isrOrdinary = isrOrdinaryBase;
    let isrSeparation = 0;
    let methodNote = '';

    if (separationTaxableAmount <= 0) {
      methodNote = p.separationSubtotal > 0
        ? `Los pagos por separación quedan totalmente exentos (tope de 90 UMA × ${serviceYearsForExemption} años, Art. 93 Fracc. XIII LISR). Se aplica tarifa Art. 96 LISR 2026 al finiquito gravado.`
        : 'ISR calculado sobre la parte gravada del finiquito usando la Tarifa Mensual Art. 96 LISR 2026 (Anexo 8 RMF 2026).';
    } else if (separationTaxableAmount >= p.lastMonthlyOrdinarySalary) {
      isrSeparation = round2(separationTaxableAmount * effectiveRate);
      methodNote = `Se aplicó la tasa efectiva del último sueldo mensual ordinario (${fmtDec(effectiveRate * 100)}%) sobre el excedente gravado por separación (Art. 95 y 96 LISR 2026).`;
    } else {
      const combinedIsr = round2(calculateMonthlyIsr2026(ordinaryTaxableAmount + separationTaxableAmount));
      isrSeparation = round2(Math.max(0, combinedIsr - isrOrdinaryBase));
      methodNote = 'Al ser menor el gravado por separación que el último sueldo mensual ordinario, se acumuló a la tarifa mensual Art. 96 LISR 2026.';
    }

    const totalIsr = round2(isrOrdinary + isrSeparation);

    return {
      included: true,
      serviceYearsForExemption,
      separationExemptLimit,
      separationExemptAmount,
      separationTaxableAmount,
      aguinaldoExemptAmount,
      primaVacacionalExemptAmount,
      ordinaryTaxableAmount,
      lastMonthlyOrdinarySalary: round2(p.lastMonthlyOrdinarySalary),
      effectiveRatePercent: round2(effectiveRate * 100),
      isrOrdinary,
      isrSeparation,
      totalExempt,
      totalTaxable,
      totalIsr,
      methodNote
    };
  }

  return {
    CONSTANTS,
    TERMINATION_TYPES,
    SALARY_ZONES,
    round2,
    fmtMoney,
    fmtDec,
    legalVacationDaysForYear,
    calculateMonthlyIsr2026,
    previewSeniority,
    calculate,
    daysInMonth,
    parseIsoDate,
    toIsoDate,
    addDays,
    addYears
  };
});
