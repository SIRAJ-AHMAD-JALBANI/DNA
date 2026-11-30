import { useCallback, useEffect, useState } from 'react'
import SiteLayout from '../components/SiteLayout.jsx'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'
const SIMULATION_TYPES = [
  { key: 'SUBSTITUTION', label: 'Substitution', rate: 'substitutionRate' },
  { key: 'INSERTION', label: 'Insertion', rate: 'insertionRate' },
  { key: 'DELETION', label: 'Deletion', rate: 'deletionRate' },
  { key: 'DROPOUT', label: 'Whole-strand dropout', rate: 'dropoutRate' },
]
const EVALUATION_METHODS = ['BASELINE', 'REED_SOLOMON', 'FOUNTAIN', 'CAAR']
const EVALUATION_CHANNELS = ['SUBSTITUTION', 'INSERTION', 'DELETION', 'DROPOUT']

function ResearchPage() {
  const [auth, setAuth] = useState({ checked: false, authenticated: false })
  const [file, setFile] = useState(null)
  const [experiment, setExperiment] = useState(null)
  const [message, setMessage] = useState('')
  const [isWorking, setIsWorking] = useState(false)
  const [constraints, setConstraints] = useState({
    minGcPercent: 40,
    maxGcPercent: 60,
    maxHomopolymerLength: 3,
    policy: 'REPORT',
  })
  const [simulationForm, setSimulationForm] = useState({
    errorTypes: ['SUBSTITUTION'],
    seed: 20261129,
    substitutionRate: 1,
    insertionRate: 1,
    deletionRate: 1,
    dropoutRate: 1,
  })
  const [simulation, setSimulation] = useState(null)
  const [comparisonChunkIndex, setComparisonChunkIndex] = useState(0)
  const [comparisonChunk, setComparisonChunk] = useState(null)
  const [algorithmConfig, setAlgorithmConfig] = useState({
    algorithm: 'REED_SOLOMON',
    seed: 20261129,
    parityLength: 16,
    mode: 'NUCLEOTIDE_SUBSTITUTIONS',
    ratePercent: 2,
    symbolSize: 64,
    overhead: 1.5,
    dropoutPercent: 20,
    minimumOverhead: 0.1,
    maximumOverhead: 5,
    safetyFactor: 1.5,
  })
  const [algorithmRun, setAlgorithmRun] = useState(null)
  const [algorithmRuns, setAlgorithmRuns] = useState([])
  const [performanceSummary, setPerformanceSummary] = useState(null)
  const [researchDashboard, setResearchDashboard] = useState(null)
  const [evaluationForm, setEvaluationForm] = useState({
    experimentPublicIds: [],
    methods: ['BASELINE', 'REED_SOLOMON', 'FOUNTAIN', 'CAAR'],
    channelTypes: ['DROPOUT'],
    errorRates: '0, 5, 10, 20',
    trialCount: 30,
    seed: 20261129,
    reedSolomonParityLength: 16,
    fountainSymbolSize: 64,
    fountainOverhead: 1.5,
    caarMinimumOverhead: 0.1,
    caarMaximumOverhead: 5,
    caarSafetyFactor: 1.5,
  })
  const [evaluationEstimate, setEvaluationEstimate] = useState(null)
  const [evaluation, setEvaluation] = useState(null)
  const [evaluations, setEvaluations] = useState([])
  const [evaluationBusy, setEvaluationBusy] = useState(false)

  useEffect(() => {
    fetch(`${API_URL}/api/auth/me`, { credentials: 'include' })
      .then(async (response) => {
        const data = await response.json()
        setAuth({ checked: true, authenticated: response.ok && Boolean(data.user) })
      })
      .catch(() => setAuth({ checked: true, authenticated: false }))
  }, [])

  const loadResearchDashboard = async () => {
    const response = await fetch(`${API_URL}/api/research/dashboard`, { credentials: 'include' })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Unable to load research dashboard.')
    setResearchDashboard(data)
  }

  useEffect(() => {
    if (!auth.checked || !auth.authenticated) return
    fetch(`${API_URL}/api/research/dashboard`, { credentials: 'include' })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Unable to load research dashboard.')
        return data
      })
      .then(setResearchDashboard)
      .catch((error) => setMessage(error.message))
  }, [auth.checked, auth.authenticated])

  const loadEvaluations = useCallback(async () => {
    const response = await fetch(`${API_URL}/api/research/evaluations`, { credentials: 'include' })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Unable to load statistical evaluations.')
    return data.evaluations
  }, [])

  useEffect(() => {
    if (!auth.checked || !auth.authenticated) return
    loadEvaluations()
      .then(setEvaluations)
      .catch((error) => setMessage(error.message))
  }, [auth.checked, auth.authenticated, loadEvaluations])

  const openExperiment = async (publicId) => {
    setIsWorking(true)
    setMessage('')
    try {
      const response = await fetch(`${API_URL}/api/research/experiments/${publicId}`, {
        credentials: 'include',
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to open this experiment.')
      setExperiment(data.experiment)
      setAlgorithmRun(null)
      setAlgorithmRuns([])
      setPerformanceSummary(null)
      await Promise.all([
        loadAlgorithmRuns(publicId),
        loadResearchDashboard(),
      ])
      setMessage('Experiment history loaded.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setIsWorking(false)
    }
  }

  const validateFile = (selectedFile) => {
    if (!selectedFile) return 'Select a file.'
    if (selectedFile.size > 10 * 1024 * 1024) return 'The maximum upload size is 10 MB.'
    const allowed = /\.(txt|pdf|png|jpg|jpeg|csv|zip)$/i
    if (!allowed.test(selectedFile.name)) return 'Supported formats: TXT, PDF, PNG, JPG, CSV, and ZIP.'
    return ''
  }

  const upload = async (event) => {
    event.preventDefault()
    const validationError = validateFile(file)
    if (validationError) {
      setMessage(validationError)
      return
    }

    setIsWorking(true)
    setMessage('')
    try {
      const formData = new FormData()
      formData.append('file', file)
      const response = await fetch(`${API_URL}/api/research/experiments`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to upload the file.')
      setExperiment(data.experiment)
      setSimulation(null)
      setComparisonChunk(null)
      setAlgorithmRun(null)
      setAlgorithmRuns([])
      setPerformanceSummary(null)
      await loadResearchDashboard()
      setMessage('File uploaded and experiment created.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setIsWorking(false)
    }
  }

  const loadAlgorithmRuns = async (publicId) => {
    const [runsResponse, metricsResponse] = await Promise.all([
      fetch(`${API_URL}/api/research/experiments/${publicId}/algorithm-runs`, { credentials: 'include' }),
      fetch(`${API_URL}/api/research/experiments/${publicId}/metrics`, { credentials: 'include' }),
    ])
    const [runsData, metricsData] = await Promise.all([runsResponse.json(), metricsResponse.json()])
    if (!runsResponse.ok) throw new Error(runsData.error || 'Unable to load previous algorithm runs.')
    if (!metricsResponse.ok) throw new Error(metricsData.error || 'Unable to load performance metrics.')
    setAlgorithmRuns(runsData.algorithmRuns)
    setPerformanceSummary(metricsData)
  }

  const waitForAlgorithmRun = async (publicId, runId) => {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 500))
      const response = await fetch(
        `${API_URL}/api/research/experiments/${publicId}/algorithm-runs/${runId}`,
        { credentials: 'include' },
      )
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to check algorithm run status.')
      setAlgorithmRun(data.algorithmRun)
      if (['COMPLETED', 'FAILED'].includes(data.algorithmRun.status)) return data.algorithmRun
    }
    return null
  }

  const runCorrectionAlgorithm = async (event) => {
    event.preventDefault()
    if (!experiment?.publicId) return
    const payload = algorithmConfig.algorithm === 'REED_SOLOMON'
      ? {
        algorithm: algorithmConfig.algorithm,
        seed: Number(algorithmConfig.seed),
        parityLength: Number(algorithmConfig.parityLength),
        mode: algorithmConfig.mode,
        rate: Number(algorithmConfig.ratePercent) / 100,
      }
      : {
        algorithm: algorithmConfig.algorithm,
        seed: Number(algorithmConfig.seed),
        symbolSize: Number(algorithmConfig.symbolSize),
        overhead: Number(algorithmConfig.overhead),
        dropoutRate: Number(algorithmConfig.dropoutPercent) / 100,
        ...(algorithmConfig.algorithm === 'CAAR' ? {
          fixedOverhead: Number(algorithmConfig.overhead),
          minimumOverhead: Number(algorithmConfig.minimumOverhead),
          maximumOverhead: Number(algorithmConfig.maximumOverhead),
          safetyFactor: Number(algorithmConfig.safetyFactor),
        } : {}),
      }

    setIsWorking(true)
    setMessage('')
    try {
      const response = await fetch(`${API_URL}/api/research/experiments/${experiment.publicId}/algorithm-runs`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to run the correction algorithm.')
      setAlgorithmRun(data.algorithmRun)
      const finishedRun = data.algorithmRun.status === 'PENDING'
        ? await waitForAlgorithmRun(experiment.publicId, data.algorithmRun.id)
        : data.algorithmRun
      await loadAlgorithmRuns(experiment.publicId)
      if (!finishedRun) {
        setMessage('Algorithm run is still queued. Keep the research worker running and refresh the run history shortly.')
        return
      }
      setMessage(finishedRun.success
        ? 'Algorithm recovery passed file-integrity verification.'
        : 'Recovery was not verified. See the run report for its failure reason.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setIsWorking(false)
    }
  }

  const downloadAlgorithmRecovery = async (runId) => {
    if (!experiment?.publicId || !runId) return
    try {
      const response = await fetch(
        `${API_URL}/api/research/experiments/${experiment.publicId}/algorithm-runs/${runId}/download`,
        { credentials: 'include' },
      )
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Unable to download the algorithm recovery.')
      }
      const objectUrl = URL.createObjectURL(await response.blob())
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = `recovered-${experiment.originalFile?.name || 'file'}`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(objectUrl)
    } catch (error) {
      setMessage(error.message)
    }
  }

  const updateEvaluationForm = (field, value) => {
    setEvaluationForm((current) => ({ ...current, [field]: value }))
    setEvaluationEstimate(null)
  }

  const evaluationPayload = () => {
    const errorRatesPercent = evaluationForm.errorRates
      .split(',')
      .map((rate) => rate.trim())
      .map((rate) => rate === '' ? Number.NaN : Number(rate))
    if (evaluationForm.experimentPublicIds.length < 1) {
      throw new Error('Select at least one uploaded dataset.')
    }
    if (evaluationForm.methods.length < 2) {
      throw new Error('Select at least two methods for comparison.')
    }
    if (errorRatesPercent.some((rate) => !Number.isFinite(rate))) {
      throw new Error('Enter comma-separated numeric error rates from 0 to 100.')
    }
    return {
      experimentPublicIds: evaluationForm.experimentPublicIds,
      methods: evaluationForm.methods,
      channelTypes: evaluationForm.channelTypes,
      errorRatesPercent,
      trialCount: Number(evaluationForm.trialCount),
      seed: Number(evaluationForm.seed),
      options: {
        reedSolomonParityLength: Number(evaluationForm.reedSolomonParityLength),
        fountainSymbolSize: Number(evaluationForm.fountainSymbolSize),
        fountainOverhead: Number(evaluationForm.fountainOverhead),
        caarMinimumOverhead: Number(evaluationForm.caarMinimumOverhead),
        caarMaximumOverhead: Number(evaluationForm.caarMaximumOverhead),
        caarSafetyFactor: Number(evaluationForm.caarSafetyFactor),
      },
      constraints: {
        minGcPercent: constraints.minGcPercent,
        maxGcPercent: constraints.maxGcPercent,
        maxHomopolymerLength: constraints.maxHomopolymerLength,
      },
    }
  }

  const estimateEvaluation = async (event) => {
    event.preventDefault()
    setEvaluationBusy(true)
    setMessage('')
    try {
      const response = await fetch(`${API_URL}/api/research/evaluations/estimate`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(evaluationPayload()),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to estimate evaluation workload.')
      setEvaluationEstimate(data)
    } catch (error) {
      setMessage(error.message)
    } finally {
      setEvaluationBusy(false)
    }
  }

  const fetchEvaluation = async (publicId) => {
    const response = await fetch(`${API_URL}/api/research/evaluations/${publicId}`, {
      credentials: 'include',
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Unable to load evaluation results.')
    setEvaluation(data.evaluation)
    return data.evaluation
  }

  const waitForEvaluation = async (publicId) => {
    for (let attempt = 0; attempt < 180; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      const latest = await fetchEvaluation(publicId)
      if (['COMPLETED', 'FAILED'].includes(latest.status)) return latest
    }
    return null
  }

  const startEvaluation = async () => {
    setEvaluationBusy(true)
    setMessage('')
    try {
      const response = await fetch(`${API_URL}/api/research/evaluations`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(evaluationPayload()),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to create statistical evaluation.')
      setEvaluation(data.evaluation)
      setEvaluations(await loadEvaluations())
      const completed = ['PENDING', 'RUNNING'].includes(data.evaluation.status)
        ? await waitForEvaluation(data.evaluation.publicId)
        : data.evaluation
      if (completed) await fetchEvaluation(data.evaluation.publicId)
      setEvaluations(await loadEvaluations())
      setMessage(completed
        ? 'Evaluation finished. Inspect the retained trial records and confidence intervals below.'
        : 'Evaluation is still running. Refresh its status to see current results.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setEvaluationBusy(false)
    }
  }

  const downloadEvaluationExport = async (scope, format) => {
    if (!evaluation?.publicId) return
    try {
      const response = await fetch(
        `${API_URL}/api/research/evaluations/${evaluation.publicId}/export?scope=${scope}&format=${format}`,
        { credentials: 'include' },
      )
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Unable to export evaluation results.')
      }
      const objectUrl = URL.createObjectURL(await response.blob())
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = `dna-store-evaluation-${evaluation.publicId}-${scope}.${format}`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(objectUrl)
    } catch (error) {
      setMessage(error.message)
    }
  }

  const evaluationSummaries = evaluation?.summary || []
  const storagePoints = evaluationSummaries.filter((summary) =>
    Number.isFinite(summary.recoverySuccessRate) &&
    Number.isFinite(summary.metrics?.dnaBitEquivalentStorageOverheadPercent?.mean))
  const minimumStorage = Math.min(
    0,
    ...storagePoints.map((summary) => summary.metrics.dnaBitEquivalentStorageOverheadPercent.mean),
  )
  const maximumStorage = Math.max(
    0,
    ...storagePoints.map((summary) => summary.metrics.dnaBitEquivalentStorageOverheadPercent.mean),
  )
  const storageRange = maximumStorage - minimumStorage || 1
  const maxRuntime = Math.max(1, ...evaluationSummaries.flatMap((summary) => [
    summary.metrics?.encodingTimeMs?.mean || 0,
    summary.metrics?.decodingTimeMs?.mean || 0,
  ]))

  const runSimulation = async (event) => {
    event.preventDefault()
    if (!experiment?.publicId) return
    const payload = {
      errorTypes: simulationForm.errorTypes,
      seed: Number(simulationForm.seed),
      substitutionRate: simulationForm.errorTypes.includes('SUBSTITUTION') ? simulationForm.substitutionRate / 100 : 0,
      insertionRate: simulationForm.errorTypes.includes('INSERTION') ? simulationForm.insertionRate / 100 : 0,
      deletionRate: simulationForm.errorTypes.includes('DELETION') ? simulationForm.deletionRate / 100 : 0,
      dropoutRate: simulationForm.errorTypes.includes('DROPOUT') ? simulationForm.dropoutRate / 100 : 0,
    }

    setIsWorking(true)
    setMessage('')
    try {
      const response = await fetch(`${API_URL}/api/research/experiments/${experiment.publicId}/simulations`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to run the error simulation.')
      setSimulation(data.simulation)
      setComparisonChunk(data.simulation.previewChunks[0] || null)
      setComparisonChunkIndex(0)
      setMessage('Seeded error simulation completed and saved.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setIsWorking(false)
    }
  }

  const loadComparisonChunk = async () => {
    if (!experiment?.publicId || !simulation?.id) return
    setIsWorking(true)
    try {
      const response = await fetch(
        `${API_URL}/api/research/experiments/${experiment.publicId}/simulations/${simulation.id}/chunks/${comparisonChunkIndex}`,
        { credentials: 'include' },
      )
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to load the sequence comparison.')
      setComparisonChunk(data.chunk)
    } catch (error) {
      setMessage(error.message)
    } finally {
      setIsWorking(false)
    }
  }

  const runAction = async (action) => {
    if (!experiment?.publicId) return
    setIsWorking(true)
    setMessage('')
    try {
      const response = await fetch(`${API_URL}/api/research/experiments/${experiment.publicId}/${action}`, {
        method: 'POST',
        credentials: 'include',
        headers: action === 'encode' ? { 'Content-Type': 'application/json' } : undefined,
        body: action === 'encode' ? JSON.stringify({ constraints }) : undefined,
      })
      const data = await response.json()
      if (data.experiment) setExperiment(data.experiment)
      if (!response.ok) throw new Error(data.error || `Unable to ${action} the experiment.`)
      setMessage(action === 'encode' ? 'DNA encoding completed.' : 'Decoding completed.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setIsWorking(false)
    }
  }

  const downloadRecoveredFile = async () => {
    if (!experiment?.publicId) return
    try {
      const response = await fetch(`${API_URL}/api/research/experiments/${experiment.publicId}/download`, {
        credentials: 'include',
      })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Unable to download the recovered file.')
      }
      const blob = await response.blob()
      const disposition = response.headers.get('Content-Disposition') || ''
      const match = disposition.match(/filename="([^"]+)"/)
      const downloadName = match?.[1] || `recovered-${experiment.originalFile?.name || 'file'}`
      const objectUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = downloadName
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(objectUrl)
    } catch (error) {
      setMessage(error.message)
    }
  }

  if (!auth.checked) {
    return <SiteLayout><main className="subpage"><p className="section-copy">Checking authentication...</p></main></SiteLayout>
  }

  if (!auth.authenticated) {
    return <SiteLayout><main className="subpage"><p className="eyebrow">Private research workspace</p><h1>Sign in to run DNA storage experiments.</h1><p className="section-copy">Research experiments require an authenticated account.</p></main></SiteLayout>
  }

  return (
    <SiteLayout>
      <main className="subpage research-page">
        <p className="eyebrow">DNA Encoding Studio</p>
        <h1>Store, encode, and recover a file.</h1>
        <p className="subpage-intro">This milestone provides exact baseline encoding and verified file reconstruction.</p>

        {researchDashboard && (
          <section className="research-dashboard">
            <div className="section-header">
              <p className="eyebrow">Research dashboard</p>
              <h2>Your experiments and measured outcomes</h2>
            </div>
            <div className="dashboard-stat-grid">
              <div><span>Experiments</span><strong>{researchDashboard.summary.experimentCount}</strong></div>
              <div><span>Error simulations</span><strong>{researchDashboard.summary.totalErrorSimulations}</strong></div>
              <div><span>Algorithm runs</span><strong>{researchDashboard.summary.totalAlgorithmRuns}</strong></div>
              <div><span>Verified recoveries</span><strong>{researchDashboard.summary.successfulAlgorithmRuns}</strong></div>
              <div><span>Failed / unverified</span><strong>{researchDashboard.summary.failedAlgorithmRuns}</strong></div>
              <div><span>Observed recovery rate</span><strong>
                {researchDashboard.summary.observedRecoverySuccessRate === null
                  ? 'N/A'
                  : `${(researchDashboard.summary.observedRecoverySuccessRate * 100).toFixed(1)}%`}
              </strong></div>
            </div>
            <p className="simulation-explanation">{researchDashboard.measurementNote}</p>
            {researchDashboard.summary.algorithms.length > 0 && (
              <div className="dashboard-algorithms">
                {researchDashboard.summary.algorithms.map((item) => (
                  <article className="performance-row" key={item.algorithmName}>
                    <div className="performance-row-heading">
                      <strong>{item.algorithmName}</strong>
                      <span>{item.successCount}/{item.runCount} verified</span>
                    </div>
                    <div className="performance-bar" role="img" aria-label={`${item.algorithmName} recovery success rate ${(item.observedRecoverySuccessRate * 100).toFixed(1)} percent`}>
                      <span style={{ width: `${item.observedRecoverySuccessRate * 100}%` }} />
                    </div>
                    <small>
                      Mean overhead {item.averageStorageOverhead === null ? 'N/A' : `${(item.averageStorageOverhead * 100).toFixed(2)}%`} ·
                      {' '}encode/decode {item.averageEncodingTimeMs?.toFixed(2) ?? 'N/A'}/{item.averageDecodingTimeMs?.toFixed(2) ?? 'N/A'} ms ·
                      {' '}BER {item.averageBitErrorRate === null ? 'N/A' : item.averageBitErrorRate.toExponential(2)}
                    </small>
                  </article>
                ))}
              </div>
            )}
            {researchDashboard.recentExperiments.length > 0 && (
              <div className="experiment-history">
                <h3>Recent experiments</h3>
                {researchDashboard.recentExperiments.map((item) => (
                  <button
                    className="experiment-history-item"
                    key={item.publicId}
                    type="button"
                    onClick={() => openExperiment(item.publicId)}
                    disabled={isWorking}
                  >
                    <strong>{item.name || item.publicId}</strong>
                    <span>{item.status} · {item.originalFile?.name || 'No file'} · {item.algorithmRunCount} algorithm run(s)</span>
                    <small>{new Date(item.createdAt).toLocaleString()}</small>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        <section className="statistical-evaluation-panel">
          <div className="section-header">
            <p className="eyebrow">Statistical evaluation</p>
            <h2>Compare methods across paired trials</h2>
          </div>
          <p className="simulation-explanation">
            Each selected dataset, channel condition, and trial index shares a deterministic channel seed
            across methods. A fresh random generator is used for each trial. Unsupported method/channel
            combinations are retained and labeled, not counted as decoding failures. Equal seeds do not
            guarantee equal realized corruption when encoded strand lengths differ.
          </p>
          <form className="evaluation-form" onSubmit={estimateEvaluation}>
            <fieldset>
              <legend>Uploaded datasets</legend>
              <div className="evaluation-choice-grid">
                {(researchDashboard?.recentExperiments || [])
                  .filter((item) => item.originalFile)
                  .map((item) => (
                    <label key={item.publicId}>
                      <input
                        type="checkbox"
                        checked={evaluationForm.experimentPublicIds.includes(item.publicId)}
                        onChange={(event) => updateEvaluationForm(
                          'experimentPublicIds',
                          event.target.checked
                            ? [...evaluationForm.experimentPublicIds, item.publicId]
                            : evaluationForm.experimentPublicIds.filter((id) => id !== item.publicId),
                        )}
                      />
                      <span>{item.name || item.originalFile.name} · {(item.originalFile.sizeBytes / 1024).toFixed(1)} KB</span>
                    </label>
                  ))}
                {!(researchDashboard?.recentExperiments || []).some((item) => item.originalFile) && (
                  <small>Upload a file to create a dataset for evaluation.</small>
                )}
              </div>
            </fieldset>
            <div className="evaluation-settings-grid">
              <fieldset>
                <legend>Methods (select at least two)</legend>
                {EVALUATION_METHODS.map((method) => (
                  <label className="evaluation-checkbox" key={method}>
                    <input
                      type="checkbox"
                      checked={evaluationForm.methods.includes(method)}
                      onChange={(event) => updateEvaluationForm(
                        'methods',
                        event.target.checked
                          ? [...evaluationForm.methods, method]
                          : evaluationForm.methods.filter((item) => item !== method),
                      )}
                    />
                    {method.replace('_', ' ')}
                  </label>
                ))}
              </fieldset>
              <fieldset>
                <legend>Channel conditions</legend>
                {EVALUATION_CHANNELS.map((channel) => (
                  <label className="evaluation-checkbox" key={channel}>
                    <input
                      type="checkbox"
                      checked={evaluationForm.channelTypes.includes(channel)}
                      onChange={(event) => updateEvaluationForm(
                        'channelTypes',
                        event.target.checked
                          ? [...evaluationForm.channelTypes, channel]
                          : evaluationForm.channelTypes.filter((item) => item !== channel),
                      )}
                    />
                    {channel}
                  </label>
                ))}
              </fieldset>
              <label>
                Error rates (%) — comma separated
                <input
                  type="text"
                  value={evaluationForm.errorRates}
                  onChange={(event) => updateEvaluationForm('errorRates', event.target.value)}
                  placeholder="0, 5, 10, 20"
                  required
                />
              </label>
              <label>
                Trials per condition (2–200)
                <input
                  type="number"
                  min="2"
                  max="200"
                  value={evaluationForm.trialCount}
                  onChange={(event) => updateEvaluationForm('trialCount', event.target.value)}
                  required
                />
              </label>
              <label>
                Master seed
                <input
                  type="number"
                  min="0"
                  max="2147483647"
                  value={evaluationForm.seed}
                  onChange={(event) => updateEvaluationForm('seed', event.target.value)}
                  required
                />
              </label>
              <label>
                RS parity symbols
                <input
                  type="number"
                  min="1"
                  max="254"
                  value={evaluationForm.reedSolomonParityLength}
                  onChange={(event) => updateEvaluationForm('reedSolomonParityLength', event.target.value)}
                />
              </label>
              <label>
                Fountain symbol size (bytes)
                <input
                  type="number"
                  min="1"
                  max="4096"
                  value={evaluationForm.fountainSymbolSize}
                  onChange={(event) => updateEvaluationForm('fountainSymbolSize', event.target.value)}
                />
              </label>
              <label>
                Fixed fountain overhead
                <input
                  type="number"
                  min="0"
                  max="20"
                  step="0.1"
                  value={evaluationForm.fountainOverhead}
                  onChange={(event) => updateEvaluationForm('fountainOverhead', event.target.value)}
                />
              </label>
              <label>
                CAAR minimum overhead
                <input
                  type="number"
                  min="0"
                  max="20"
                  step="0.1"
                  value={evaluationForm.caarMinimumOverhead}
                  onChange={(event) => updateEvaluationForm('caarMinimumOverhead', event.target.value)}
                />
              </label>
              <label>
                CAAR maximum overhead
                <input
                  type="number"
                  min="0"
                  max="20"
                  step="0.1"
                  value={evaluationForm.caarMaximumOverhead}
                  onChange={(event) => updateEvaluationForm('caarMaximumOverhead', event.target.value)}
                />
              </label>
              <label>
                CAAR safety factor
                <input
                  type="number"
                  min="0"
                  max="20"
                  step="0.1"
                  value={evaluationForm.caarSafetyFactor}
                  onChange={(event) => updateEvaluationForm('caarSafetyFactor', event.target.value)}
                />
              </label>
            </div>
            <div className="evaluation-actions">
              <button className="secondary-btn" type="submit" disabled={evaluationBusy}>
                Estimate workload
              </button>
              <button
                className="primary-btn"
                type="button"
                onClick={startEvaluation}
                disabled={evaluationBusy || !evaluationEstimate}
              >
                Start evaluation
              </button>
            </div>
          </form>

          {evaluationEstimate && (
            <div className="evaluation-workload" role="status">
              <strong>Workload estimate before submission</strong>
              <span>{evaluationEstimate.workload.plannedTrialCount.toLocaleString()} planned trial rows</span>
              <span>{evaluationEstimate.workload.unsupportedTrialCount.toLocaleString()} unsupported combinations will be retained</span>
              <span>Up to {evaluationEstimate.workload.maximumInputMiBRead.toFixed(1)} MiB of input reads</span>
              <small>The server revalidates the 1,000-row cap before creating evaluation records.</small>
            </div>
          )}

          {evaluations.length > 0 && (
            <div className="evaluation-history">
              <h3>Saved evaluations</h3>
              {evaluations.map((item) => (
                <button
                  className="experiment-history-item"
                  key={item.publicId}
                  type="button"
                  onClick={() => fetchEvaluation(item.publicId).catch((error) => setMessage(error.message))}
                >
                  <strong>{item.status} · {item.plannedTrialCount.toLocaleString()} trials</strong>
                  <span>{item.configuration.methods.join(', ')} · seed {item.configuration.masterSeed}</span>
                  <small>{new Date(item.createdAt).toLocaleString()}</small>
                </button>
              ))}
            </div>
          )}

          {evaluation && (
            <div className="evaluation-results">
              <div className="evaluation-result-heading">
                <div>
                  <p className="eyebrow">Evaluation {evaluation.publicId}</p>
                  <h3>{evaluation.status}</h3>
                </div>
                <button
                  className="secondary-btn"
                  type="button"
                  disabled={evaluationBusy}
                  onClick={() => fetchEvaluation(evaluation.publicId).catch((error) => setMessage(error.message))}
                >
                  Refresh status
                </button>
              </div>
              <p>
                Terminal trials: {(evaluation.completedTrialCount + evaluation.failedTrialCount + evaluation.unsupportedCount).toLocaleString()}
                {' / '}{evaluation.plannedTrialCount.toLocaleString()} ·
                {' '}{evaluation.completedTrialCount} completed · {evaluation.failedTrialCount} failed ·
                {' '}{evaluation.unsupportedCount} unsupported
              </p>
              <small>
                Memory metrics in exports are process-wide heap-used/RSS deltas, not trial-local allocation or peak memory.
                Garbage collection and concurrent worker activity can affect them.
              </small>
              <div className="evaluation-actions">
                <button className="secondary-btn" type="button" onClick={() => downloadEvaluationExport('trials', 'csv')}>Raw trials CSV</button>
                <button className="secondary-btn" type="button" onClick={() => downloadEvaluationExport('summary', 'csv')}>Aggregate CSV</button>
                <button className="secondary-btn" type="button" onClick={() => downloadEvaluationExport('trials', 'json')}>Trials + summary JSON</button>
              </div>

              {evaluationSummaries.length > 0 && (
                <>
                  <section className="evaluation-chart">
                    <h4>Recovery probability by method and condition</h4>
                    <p className="simulation-explanation">Wilson 95% confidence intervals; failed supported trials remain in the denominator, unsupported trials are reported separately.</p>
                    {evaluationSummaries.map((summary) => {
                      const interval = summary.recoverySuccessWilson95
                      const rate = summary.recoverySuccessRate
                      return (
                        <article className="evaluation-chart-row" key={`${summary.datasetPublicId}-${summary.method}-${summary.conditionKey}`}>
                          <div className="evaluation-chart-label">
                            <strong>{summary.method}</strong>
                            <span>{summary.condition?.label || summary.conditionKey}</span>
                          </div>
                          <div className="evaluation-recovery-track" aria-label={`${summary.method} recovery rate`}>
                            {rate !== null && <span style={{ width: `${rate * 100}%` }} />}
                            {interval && (
                              <i style={{
                                left: `${interval.lower * 100}%`,
                                width: `${(interval.upper - interval.lower) * 100}%`,
                              }} />
                            )}
                          </div>
                          <small>
                            {rate === null ? 'No supported trials completed' : `${(rate * 100).toFixed(1)}%`}
                            {' · n='}{summary.attemptedTrialCount} · planned {summary.plannedTrialCount}
                            {' · unsupported '}{summary.unsupportedTrialCount}
                            {interval && ` · Wilson 95% ${(interval.lower * 100).toFixed(1)}–${(interval.upper * 100).toFixed(1)}%`}
                          </small>
                        </article>
                      )
                    })}
                  </section>

                  <section className="evaluation-chart">
                    <h4>DNA bit-equivalent overhead versus recovery</h4>
                    <p className="simulation-explanation">Each point is a method/condition mean; overhead uses 2 bits per nucleotide. The nucleotide expansion factor and coding redundancy are reported separately below.</p>
                    <div className="evaluation-scatter" role="img" aria-label="Storage overhead compared with recovery rate">
                      <span className="scatter-y-label">Higher bit-equivalent overhead</span>
                      {storagePoints.map((summary) => {
                        const overhead = summary.metrics.dnaBitEquivalentStorageOverheadPercent.mean
                        const bottom = 10 + ((overhead - minimumStorage) / storageRange) * 78
                        return (
                          <i
                            className={`scatter-point scatter-${summary.method.toLowerCase()}`}
                            key={`${summary.method}-${summary.conditionKey}`}
                            title={`${summary.method}, ${summary.conditionKey}: ${(summary.recoverySuccessRate * 100).toFixed(1)}% recovery, ${overhead.toFixed(2)}% overhead`}
                            style={{ left: `${summary.recoverySuccessRate * 100}%`, bottom: `${bottom}%` }}
                          />
                        )
                      })}
                      <span className="scatter-x-label">Recovery rate →</span>
                    </div>
                    <div className="evaluation-point-legend">
                      {EVALUATION_METHODS.map((method) => <span className={`legend-${method.toLowerCase()}`} key={method}>{method}</span>)}
                    </div>
                  </section>

                  <section className="evaluation-chart">
                    <h4>Encoding and decoding time</h4>
                    {evaluationSummaries.map((summary) => {
                      const encoding = summary.metrics.encodingTimeMs
                      const decoding = summary.metrics.decodingTimeMs
                      return (
                        <article className="evaluation-runtime-row" key={`runtime-${summary.method}-${summary.conditionKey}`}>
                          <strong>{summary.method} · {summary.condition?.label || summary.conditionKey}</strong>
                          <span>Encode {encoding.mean === null ? 'N/A' : `${encoding.mean.toFixed(2)} ms (n=${encoding.sampleCount})`}</span>
                          <div className="evaluation-runtime-track"><i style={{ width: `${Math.min(100, (encoding.mean || 0) / maxRuntime * 100)}%` }} /></div>
                          <span>Decode {decoding.mean === null ? 'N/A' : `${decoding.mean.toFixed(2)} ms (n=${decoding.sampleCount})`}</span>
                          <div className="evaluation-runtime-track decoding"><i style={{ width: `${Math.min(100, (decoding.mean || 0) / maxRuntime * 100)}%` }} /></div>
                        </article>
                      )
                    })}
                  </section>

                  {evaluationSummaries.filter((summary) => summary.method === 'CAAR').length > 0 && (
                    <section className="evaluation-chart">
                      <h4>CAAR adaptation behavior (proposed method)</h4>
                      {evaluationSummaries.filter((summary) => summary.method === 'CAAR').map((summary) => (
                        <article className="evaluation-chart-row" key={`caar-${summary.conditionKey}`}>
                          <strong>{summary.condition?.label || summary.conditionKey}</strong>
                          <span>
                            Adaptive mean overhead: {summary.metrics.caarSelectedAdaptiveOverhead.mean === null
                              ? 'N/A'
                              : `${(summary.metrics.caarSelectedAdaptiveOverhead.mean * 100).toFixed(2)}%`}
                          </span>
                          <span>
                            Recovery adaptive/fixed: {summary.caarAdaptiveRecoveryRate === null
                              ? 'N/A'
                              : `${(summary.caarAdaptiveRecoveryRate * 100).toFixed(1)}%`}
                            {' / '}{summary.caarFixedRecoveryRate === null
                              ? 'N/A'
                              : `${(summary.caarFixedRecoveryRate * 100).toFixed(1)}%`}
                            {' · paired n='}{summary.caarPairedTrialCount}
                          </span>
                          {summary.caarPairedSuccessRateDifferenceIntervalStatus && (
                            <span>
                              Paired difference (adaptive − fixed): {summary.caarPairedSuccessRateDifference === null
                                ? 'N/A'
                                : `${(summary.caarPairedSuccessRateDifference * 100).toFixed(1)} percentage points`}
                              {' · adaptive-only '}{summary.caarAdaptiveOnlySuccessCount}
                              {' · fixed-only '}{summary.caarFixedOnlySuccessCount}
                              {' · both successful '}{summary.caarBothSuccessCount}
                              {' · both failed '}{summary.caarBothFailedCount}
                              {' · paired 95% interval not estimated'}
                            </span>
                          )}
                          <span>
                            Mean storage difference (adaptive − fixed): {summary.caarStorageOverheadDifferencePercent.mean === null
                              ? 'N/A'
                              : `${summary.caarStorageOverheadDifferencePercent.mean.toFixed(2)} percentage points`}
                          </span>
                        </article>
                      ))}
                      <small>CAAR is a proposed research contribution. No superiority is implied by these trial summaries.</small>
                    </section>
                  )}
                  <details className="evaluation-trial-details">
                    <summary>First 20 raw trial records ({evaluation.trials.length} total retained)</summary>
                    {evaluation.trials.slice(0, 20).map((trial) => (
                      <article className="sequence-card" key={trial.id}>
                        <strong>{trial.method} · {trial.condition?.label || trial.conditionKey} · trial {trial.trialIndex + 1} · {trial.status}</strong>
                        <small>{trial.reasonCode || 'No failure'} · channel seed {trial.channelSeed} · algorithm seed {trial.algorithmSeed}</small>
                        {trial.reasonMessage && <small>{trial.reasonMessage}</small>}
                      </article>
                    ))}
                  </details>
                </>
              )}
            </div>
          )}
        </section>

        <form className="research-upload" onSubmit={upload}>
          <label>
            Supported file
            <input
              type="file"
              accept=".txt,.pdf,.png,.jpg,.jpeg,.csv,.zip"
              onChange={(event) => setFile(event.target.files?.[0] || null)}
              required
            />
          </label>
          {file && <p className="research-file-meta">{file.name} · {Math.ceil(file.size / 1024)} KB</p>}
          <button className="primary-btn" type="submit" disabled={isWorking}>Upload and create experiment</button>
        </form>

        {message && <p className="form-message" role="status">{message}</p>}

        {experiment && (
          <section className="research-results">
            <div className="research-summary">
              <div><span>Experiment</span><strong>{experiment.publicId}</strong></div>
              <div><span>Status</span><strong>{experiment.status}</strong></div>
              {experiment.originalFile && <div><span>Original SHA-256</span><strong className="hash-value">{experiment.originalFile.sha256}</strong></div>}
            </div>

            <section className="algorithm-panel">
              <p className="eyebrow">Error correction and recovery</p>
              <h2>Compare protected recovery algorithms</h2>
              <p className="simulation-explanation">
                Reed-Solomon uses GF(256) byte symbols and reports unsupported correction patterns.
                Insertions/deletions are not part of this aligned symbol-channel model. The LT-like
                fountain mode uses redundant XOR symbols and a peeling decoder for independent symbol dropout.
                CAAR is a proposed model under evaluation, not an established standard or proven superior method.
              </p>
              <form className="simulation-form" onSubmit={runCorrectionAlgorithm}>
                <div className="simulation-settings">
                  <label>
                    Algorithm
                    <select
                      value={algorithmConfig.algorithm}
                      onChange={(event) => setAlgorithmConfig((current) => ({ ...current, algorithm: event.target.value }))}
                    >
                      <option value="REED_SOLOMON">Reed-Solomon (GF(256))</option>
                      <option value="FOUNTAIN">LT-like fountain / peeling</option>
                      <option value="CAAR">Proposed CAAR vs fixed baseline</option>
                    </select>
                  </label>
                  <label>
                    Reproducible seed
                    <input
                      type="number"
                      min="0"
                      max="2147483647"
                      step="1"
                      value={algorithmConfig.seed}
                      onChange={(event) => setAlgorithmConfig((current) => ({ ...current, seed: Number(event.target.value) }))}
                    />
                  </label>
                  {algorithmConfig.algorithm === 'REED_SOLOMON' ? (
                    <>
                      <label>
                        Parity symbols (1–254)
                        <input
                          type="number"
                          min="1"
                          max="254"
                          step="1"
                          value={algorithmConfig.parityLength}
                          onChange={(event) => setAlgorithmConfig((current) => ({ ...current, parityLength: Number(event.target.value) }))}
                        />
                      </label>
                      <label>
                        Channel mode
                        <select
                          value={algorithmConfig.mode}
                          onChange={(event) => setAlgorithmConfig((current) => ({ ...current, mode: event.target.value }))}
                        >
                          <option value="NUCLEOTIDE_SUBSTITUTIONS">Nucleotide substitutions</option>
                          <option value="ERASURES">Known symbol erasures</option>
                        </select>
                      </label>
                      <label>
                        {algorithmConfig.mode === 'ERASURES' ? 'Byte-symbol erasure rate (%)' : 'Per-nucleotide substitution rate (%)'}
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.1"
                          value={algorithmConfig.ratePercent}
                          onChange={(event) => setAlgorithmConfig((current) => ({ ...current, ratePercent: Number(event.target.value) }))}
                        />
                      </label>
                    </>
                  ) : (
                    <>
                      <label>
                        Symbol size (bytes)
                        <input
                          type="number"
                          min="1"
                          max="4096"
                          step="1"
                          value={algorithmConfig.symbolSize}
                          onChange={(event) => setAlgorithmConfig((current) => ({ ...current, symbolSize: Number(event.target.value) }))}
                        />
                      </label>
                      <label>
                        {algorithmConfig.algorithm === 'CAAR' ? 'Fixed baseline overhead' : 'Redundancy overhead ratio'}
                        <input
                          type="number"
                          min="0"
                          max="20"
                          step="0.1"
                          value={algorithmConfig.overhead}
                          onChange={(event) => setAlgorithmConfig((current) => ({ ...current, overhead: Number(event.target.value) }))}
                        />
                      </label>
                      {algorithmConfig.algorithm === 'CAAR' && (
                        <>
                          <label>
                            Minimum adaptive overhead
                            <input
                              type="number"
                              min="0"
                              max="20"
                              step="0.1"
                              value={algorithmConfig.minimumOverhead}
                              onChange={(event) => setAlgorithmConfig((current) => ({ ...current, minimumOverhead: Number(event.target.value) }))}
                            />
                          </label>
                          <label>
                            Maximum adaptive overhead
                            <input
                              type="number"
                              min="0"
                              max="20"
                              step="0.1"
                              value={algorithmConfig.maximumOverhead}
                              onChange={(event) => setAlgorithmConfig((current) => ({ ...current, maximumOverhead: Number(event.target.value) }))}
                            />
                          </label>
                          <label>
                            Redundancy safety factor
                            <input
                              type="number"
                              min="0"
                              max="20"
                              step="0.1"
                              value={algorithmConfig.safetyFactor}
                              onChange={(event) => setAlgorithmConfig((current) => ({ ...current, safetyFactor: Number(event.target.value) }))}
                            />
                          </label>
                        </>
                      )}
                      <label>
                        Encoded symbol dropout (%)
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.1"
                          value={algorithmConfig.dropoutPercent}
                          onChange={(event) => setAlgorithmConfig((current) => ({ ...current, dropoutPercent: Number(event.target.value) }))}
                        />
                      </label>
                    </>
                  )}
                </div>
                <button className="primary-btn" type="submit" disabled={isWorking}>
                  Run algorithm and verify recovery
                </button>
              </form>

              {algorithmRun && (
                <div className="simulation-results">
                  <h3>{algorithmRun.success ? 'Recovery verified' : 'Recovery not verified'}</h3>
                  <p>{algorithmRun.reasonMessage}</p>
                  <div className="constraint-metrics">
                    <div><span>Encoded bytes</span><strong>{algorithmRun.encodedByteLength}</strong></div>
                    <div><span>Encoded DNA length</span><strong>{algorithmRun.encodedNucleotideCount.toLocaleString()} nt</strong></div>
                    <div><span>Storage overhead</span><strong>{(algorithmRun.storageOverhead * 100).toFixed(2)}%</strong></div>
                    <div><span>Encoding time</span><strong>{algorithmRun.encodingTimeMs.toFixed(2)} ms</strong></div>
                    <div><span>Channel simulation</span><strong>{algorithmRun.simulationTimeMs.toFixed(2)} ms</strong></div>
                    <div><span>Decoding time</span><strong>{algorithmRun.decodingTimeMs.toFixed(2)} ms</strong></div>
                    <div><span>Original SHA-256</span><strong className="hash-value">{algorithmRun.originalSha256}</strong></div>
                    <div><span>Recovered SHA-256</span><strong className="hash-value">{algorithmRun.recoveredSha256 || 'Unavailable'}</strong></div>
                  </div>
                  {algorithmRun.statistics.sequencePreview?.length > 0 && (
                    <div className="sequence-comparison">
                      <p className="eyebrow">
                        {algorithmRun.algorithmName === 'REED_SOLOMON_GF256'
                          ? 'Reed-Solomon DNA codeword samples'
                          : 'LT-like encoded DNA strand samples'}
                      </p>
                      {algorithmRun.statistics.sequencePreview.map((preview) => (
                        <article className="sequence-card" key={preview.codewordIndex ?? preview.symbolIndex}>
                          <strong>
                            {algorithmRun.algorithmName === 'REED_SOLOMON_GF256'
                              ? `Codeword ${preview.codewordIndex}`
                              : `Encoded symbol ${preview.symbolIndex} · ${preview.isDropped ? 'dropped' : 'retained'}`}
                          </strong>
                          {preview.originalSequence && <>
                            <small>Before channel</small>
                            <code>{preview.originalSequence}</code>
                            <small>After channel</small>
                            <code>{preview.corruptedSequence}</code>
                            <small>After decoder</small>
                            <code>{preview.correctedSequence || 'Not recovered'}</code>
                          </>}
                          {preview.sequence && <code>{preview.sequence}</code>}
                        </article>
                      ))}
                    </div>
                  )}
                  {algorithmRun.algorithmName === 'CAAR_ADAPTIVE_REDUNDANCY' && (
                    <>
                      <p>
                        Selected overhead: {(algorithmRun.configuration.selectedAdaptiveOverhead * 100).toFixed(2)}%;
                        {' '}channel class: {algorithmRun.configuration.channelClass};
                        {' '}estimated reliability: {(algorithmRun.configuration.estimatedChannelReliability * 100).toFixed(1)}%.
                      </p>
                      <div className="constraint-metrics">
                        <div><span>Adaptive recovery</span><strong>{algorithmRun.statistics.adaptiveRun.success ? 'Verified' : 'Failed'}</strong></div>
                        <div><span>Fixed baseline recovery</span><strong>{algorithmRun.statistics.fixedBaselineRun.success ? 'Verified' : 'Failed'}</strong></div>
                        <div><span>Adaptive DNA storage overhead</span><strong>{(algorithmRun.statistics.adaptiveRun.storageOverhead * 100).toFixed(2)}%</strong></div>
                        <div><span>Fixed-baseline DNA storage overhead</span><strong>{(algorithmRun.statistics.fixedBaselineRun.storageOverhead * 100).toFixed(2)}%</strong></div>
                      </div>
                      <small>
                        One seeded trial is a measured outcome, not evidence that the adaptive method is generally superior.
                      </small>
                    </>
                  )}
                  {algorithmRun.downloadAvailable && (
                    <button className="secondary-btn" type="button" onClick={() => downloadAlgorithmRecovery(algorithmRun.id)}>
                      Download verified algorithm recovery
                    </button>
                  )}
                </div>
              )}

              {algorithmRuns.length > 0 && (
                <div className="algorithm-history">
                  <h3>Algorithm run history</h3>
                  {algorithmRuns.map((run) => (
                    <article className="sequence-card" key={run.id}>
                      <strong>{run.algorithmName} · {run.success ? 'Verified' : 'Failed'}</strong>
                      <small>
                        {new Date(run.createdAt).toLocaleString()} · DNA storage overhead {(run.storageOverhead * 100).toFixed(2)}%
                        {' · '}encode {run.encodingTimeMs.toFixed(2)} ms · decode {run.decodingTimeMs.toFixed(2)} ms
                      </small>
                      {run.downloadAvailable && (
                        <button className="secondary-btn" type="button" onClick={() => downloadAlgorithmRecovery(run.id)}>
                          Download this recovery
                        </button>
                      )}
                    </article>
                  ))}
                </div>
              )}
              {performanceSummary?.algorithms?.length > 0 && (
                <div className="performance-dashboard">
                  <p className="eyebrow">Measured performance</p>
                  <h3>Results from saved runs</h3>
                  <p className="simulation-explanation">{performanceSummary.measurementNote}</p>
                  {performanceSummary.algorithms.map((summary) => (
                    <article className="performance-row" key={summary.algorithmName}>
                      <div className="performance-row-heading">
                        <strong>{summary.algorithmName}</strong>
                        <span>{summary.successCount}/{summary.runCount} verified</span>
                      </div>
                      <div
                        className="performance-bar"
                        role="img"
                        aria-label={`${summary.algorithmName} observed recovery success rate ${(summary.observedRecoverySuccessRate * 100).toFixed(1)} percent`}
                      >
                        <span style={{ width: `${summary.observedRecoverySuccessRate * 100}%` }} />
                      </div>
                      <small>
                        Observed success {(summary.observedRecoverySuccessRate * 100).toFixed(1)}% ·
                        {' '}mean overhead {summary.averageStorageOverhead === null ? 'N/A' : `${(summary.averageStorageOverhead * 100).toFixed(2)}%`} ·
                        {' '}mean encode/decode {summary.averageEncodingTimeMs?.toFixed(2) ?? 'N/A'}/{summary.averageDecodingTimeMs?.toFixed(2) ?? 'N/A'} ms ·
                        {' '}mean BER {summary.averageBitErrorRate === null ? 'N/A' : summary.averageBitErrorRate.toExponential(2)}
                      </small>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <div className="research-actions">
              <div className="constraint-settings">
                <label>
                  Minimum GC (%)
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={constraints.minGcPercent}
                    onChange={(event) => setConstraints((current) => ({ ...current, minGcPercent: Number(event.target.value) }))}
                  />
                </label>
                <label>
                  Maximum GC (%)
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={constraints.maxGcPercent}
                    onChange={(event) => setConstraints((current) => ({ ...current, maxGcPercent: Number(event.target.value) }))}
                  />
                </label>
                <label>
                  Maximum homopolymer run
                  <input
                    type="number"
                    min="1"
                    max="100"
                    step="1"
                    value={constraints.maxHomopolymerLength}
                    onChange={(event) => setConstraints((current) => ({ ...current, maxHomopolymerLength: Number(event.target.value) }))}
                  />
                </label>
                <label>
                  Constraint behavior
                  <select
                    value={constraints.policy}
                    onChange={(event) => setConstraints((current) => ({ ...current, policy: event.target.value }))}
                  >
                    <option value="REPORT">Report violations</option>
                    <option value="REJECT">Reject invalid encoding</option>
                  </select>
                </label>
              </div>
              <p className="constraint-explanation">
                GC content is calculated as (G + C) / sequence length × 100. Homopolymer limits count
                consecutive identical bases. Report mode leaves the baseline DNA unchanged; reject mode
                blocks recovery when any sequence violates the selected limits.
              </p>
              <button
                className="primary-btn"
                type="button"
                onClick={() => runAction('encode')}
                disabled={isWorking || experiment.encoding?.status === 'COMPLETED'}
              >
                {experiment.encoding?.status === 'COMPLETED' ? 'Encoding complete' : 'Encode DNA'}
              </button>
              <button
                className="secondary-btn"
                type="button"
                onClick={() => runAction('decode')}
                disabled={isWorking || experiment.encoding?.status !== 'COMPLETED'}
              >
                Decode and recover
              </button>
            </div>

            {experiment.encoding?.constraintReport && (
              <section className="constraint-report">
                <p className="eyebrow">Biological constraint analysis</p>
                <h2>{experiment.encoding.constraintReport.compliantSequenceCount} of {experiment.encoding.constraintReport.sequenceCount} sequences compliant</h2>
                <div className="constraint-metrics">
                  <div><span>GC compliance</span><strong>{experiment.encoding.constraintReport.gcCompliancePercent.toFixed(1)}%</strong></div>
                  <div><span>Homopolymer compliance</span><strong>{experiment.encoding.constraintReport.homopolymerCompliancePercent.toFixed(1)}%</strong></div>
                  <div><span>Longest run observed</span><strong>{experiment.encoding.constraintReport.maxHomopolymerObserved}</strong></div>
                  <div><span>Observed GC range</span><strong>
                    {experiment.encoding.constraintReport.minGcPercentObserved === null
                      ? 'Not applicable'
                      : `${experiment.encoding.constraintReport.minGcPercentObserved.toFixed(1)}%–${experiment.encoding.constraintReport.maxGcPercentObserved.toFixed(1)}%`}
                  </strong></div>
                </div>
                {experiment.encoding.constraintReport.gcDistribution.length > 0 && (
                  <div className="gc-distribution" aria-label="GC content distribution">
                    {experiment.encoding.constraintReport.gcDistribution.map((bucket) => (
                      <span key={bucket.range} title={`${bucket.range}% GC: ${bucket.count} sequence(s)`}>
                        {bucket.range}%: {bucket.count}
                      </span>
                    ))}
                  </div>
                )}
              </section>
            )}

            {experiment.encoding?.status === 'COMPLETED' && (
              <section className="simulation-panel">
                <p className="eyebrow">Seeded channel experiment</p>
                <h2>Error simulation</h2>
                <p className="simulation-explanation">
                  Independent per-nucleotide substitution, insertion, and deletion probabilities are applied
                  in that order; dropout is sampled once per strand. The chosen seed makes the same
                  configuration reproducible. Original DNA chunks are not changed.
                </p>
                <form className="simulation-form" onSubmit={runSimulation}>
                  <div className="simulation-type-list">
                    {SIMULATION_TYPES.map((type) => (
                      <label key={type.key}>
                        <input
                          type="checkbox"
                          checked={simulationForm.errorTypes.includes(type.key)}
                          onChange={(event) => setSimulationForm((current) => ({
                            ...current,
                            errorTypes: event.target.checked
                              ? [...current.errorTypes, type.key]
                              : current.errorTypes.filter((selected) => selected !== type.key),
                          }))}
                        />
                        {type.label}
                      </label>
                    ))}
                  </div>
                  <div className="simulation-settings">
                    {SIMULATION_TYPES.map((type) => (
                      <label key={type.key}>
                        {type.label} rate (%)
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.1"
                          value={simulationForm[type.rate]}
                          disabled={!simulationForm.errorTypes.includes(type.key)}
                          onChange={(event) => setSimulationForm((current) => ({
                            ...current,
                            [type.rate]: Number(event.target.value),
                          }))}
                        />
                      </label>
                    ))}
                    <label>
                      Reproducible seed
                      <input
                        type="number"
                        min="0"
                        max="2147483647"
                        step="1"
                        value={simulationForm.seed}
                        onChange={(event) => setSimulationForm((current) => ({
                          ...current,
                          seed: Number(event.target.value),
                        }))}
                      />
                    </label>
                  </div>
                  <button className="primary-btn" type="submit" disabled={isWorking || simulationForm.errorTypes.length === 0}>
                    Run and save simulation
                  </button>
                </form>

                {simulation && (
                  <div className="simulation-results">
                    <div className="constraint-metrics">
                      <div><span>Substitutions</span><strong>{simulation.statistics.substitutionCount}</strong></div>
                      <div><span>Insertions</span><strong>{simulation.statistics.insertionCount}</strong></div>
                      <div><span>Deletions</span><strong>{simulation.statistics.deletionCount}</strong></div>
                      <div><span>Dropped strands</span><strong>{simulation.statistics.droppedStrandCount} / {simulation.statistics.chunkCount}</strong></div>
                      <div><span>Nucleotides</span><strong>{simulation.statistics.inputNucleotideCount} → {simulation.statistics.outputNucleotideCount}</strong></div>
                      <div><span>Runtime</span><strong>{simulation.executionTimeMs} ms</strong></div>
                    </div>
                    <div className="simulation-comparison-controls">
                      <label>
                        Chunk index
                        <input
                          type="number"
                          min="0"
                          max={Math.max(0, simulation.statistics.chunkCount - 1)}
                          step="1"
                          value={comparisonChunkIndex}
                          onChange={(event) => setComparisonChunkIndex(Number(event.target.value))}
                        />
                      </label>
                      <button className="secondary-btn" type="button" onClick={loadComparisonChunk} disabled={isWorking}>
                        Load comparison
                      </button>
                    </div>
                    {comparisonChunk && (
                      <div className="sequence-comparison">
                        <p className="eyebrow">Chunk {comparisonChunk.chunkIndex} · {comparisonChunk.isDropped ? 'strand dropped' : 'strand retained'}</p>
                        <article className="sequence-card">
                          <strong>Original</strong>
                          <code>{comparisonChunk.originalSequence || '(empty sequence)'}</code>
                        </article>
                        <article className="sequence-card">
                          <strong>After simulation</strong>
                          <code>{comparisonChunk.isDropped ? '(strand dropped)' : comparisonChunk.corruptedSequence || '(empty sequence)'}</code>
                          <small>
                            {comparisonChunk.substitutionCount} substitutions · {comparisonChunk.insertionCount} insertions
                            {' · '}{comparisonChunk.deletionCount} deletions
                          </small>
                        </article>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {experiment.encoding?.chunks?.length > 0 && (
              <section className="sequence-panel">
                <div className="section-header">
                  <p className="eyebrow">Generated DNA</p>
                  <h2>{experiment.encoding.sequenceCount} sequence chunk(s)</h2>
                </div>
                <div className="sequence-list">
                  {experiment.encoding.chunks.map((chunk) => (
                    <article className="sequence-card" key={chunk.sequenceId}>
                      <strong>{chunk.sequenceId}</strong>
                      <code>{chunk.sequence || '(empty sequence)'}</code>
                      <small>
                        {chunk.nucleotideLength} nucleotides · {chunk.paddingLength} padding bits
                        {' · GC '}
                        {typeof chunk.gcPercent === 'number' ? `${chunk.gcPercent.toFixed(1)}%` : 'N/A'}
                        {' · max run '}
                        {chunk.homopolymerMax ?? 'N/A'}
                        {' · '}
                        {chunk.isValid ? 'Compliant' : 'Constraint violation'}
                      </small>
                      {!chunk.isValid && chunk.validation?.issues?.map((issue) => (
                        <small className="constraint-issue" key={issue.code}>{issue.message}</small>
                      ))}
                    </article>
                  ))}
                </div>
              </section>
            )}

            {experiment.recovery && (
              <section className="recovery-panel">
                <p className="eyebrow">Integrity verification</p>
                <h2>{experiment.recovery.success ? 'Exact recovery verified' : 'Recovery failed'}</h2>
                <p>{experiment.recovery.reasonMessage}</p>
                <div className="hash-comparison">
                  <div><span>Original</span><code>{experiment.recovery.originalSha256}</code></div>
                  <div><span>Recovered</span><code>{experiment.recovery.recoveredSha256 || 'Not available'}</code></div>
                </div>
                {experiment.recovery.success && (
                  <button className="primary-btn" type="button" onClick={downloadRecoveredFile}>Download recovered file</button>
                )}
              </section>
            )}
          </section>
        )}
      </main>
    </SiteLayout>
  )
}

export default ResearchPage
