import { useState } from 'react'
import { CheckCircle, XCircle, Loader2 } from 'lucide-react'

export default function QuizPanel({ topic, courseTitle }) {
  const [quiz, setQuiz] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [currentQ, setCurrentQ] = useState(0)
  const [selectedAnswer, setSelectedAnswer] = useState(null)
  const [answers, setAnswers] = useState(new Map())
  const [showQuiz, setShowQuiz] = useState(false)
  const [error, setError] = useState(null)

  const handleGenerate = async () => {
    setIsLoading(true)
    setError(null)
    setShowQuiz(true)
    try {
      const res = await fetch('/api/quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic,
          course_title: courseTitle,
        }),
      })
      if (!res.ok) throw new Error(`Server error: ${res.status}`)
      const data = await res.json()
      setQuiz(data.quiz || data)
      setCurrentQ(0)
      setSelectedAnswer(null)
      setAnswers(new Map())
    } catch (err) {
      setError(err.message)
    } finally {
      setIsLoading(false)
    }
  }

  const handleClose = () => {
    setShowQuiz(false)
    setQuiz(null)
    setCurrentQ(0)
    setSelectedAnswer(null)
    setAnswers(new Map())
    setError(null)
  }

  const handleSelectAnswer = (optionIndex) => {
    if (selectedAnswer !== null) return
    setSelectedAnswer(optionIndex)
    setAnswers(prev => {
      const next = new Map(prev)
      next.set(currentQ, optionIndex)
      return next
    })
  }

  const handleNext = () => {
    if (currentQ < questions.length - 1) {
      setCurrentQ(prev => prev + 1)
      setSelectedAnswer(answers.get(currentQ + 1) ?? null)
    }
  }

  const questions = quiz?.questions || []
  const question = questions[currentQ] || null
  const isAnswered = selectedAnswer !== null
  const allAnswered = answers.size === questions.length && questions.length > 0
  const isLastQuestion = currentQ === questions.length - 1

  const correctCount = questions.reduce((count, q, i) => {
    return count + (answers.get(i) === q.correct ? 1 : 0)
  }, 0)

  const getOptionStyle = (optionIndex) => {
    const base = {
      width: '100%', textAlign: 'left', padding: '12px 16px',
      borderRadius: 10, fontSize: '0.9rem', lineHeight: 1.5,
      cursor: isAnswered ? 'default' : 'pointer',
      transition: 'all 0.2s', fontWeight: 400,
      display: 'flex', alignItems: 'flex-start', gap: 10,
    }

    if (!isAnswered) {
      return {
        ...base,
        background: '#F7FAFC',
        border: '1px solid #E2E8F0',
        color: '#1A202C',
      }
    }

    const isCorrect = optionIndex === question.correct
    const isSelected = optionIndex === selectedAnswer

    if (isCorrect) {
      return {
        ...base,
        background: 'rgba(76, 175, 138, 0.08)',
        border: '1.5px solid #4CAF8A',
        color: '#1A202C',
        fontWeight: 500,
      }
    }

    if (isSelected && !isCorrect) {
      return {
        ...base,
        background: 'rgba(224, 82, 82, 0.06)',
        border: '1.5px solid #E05252',
        color: '#1A202C',
      }
    }

    return {
      ...base,
      background: '#F7FAFC',
      border: '1px solid #E2E8F0',
      color: '#94A3B8',
    }
  }

  // Quiz me button (initial state)
  if (!showQuiz) {
    return (
      <button
        onClick={handleGenerate}
        style={{
          background: 'rgba(74, 122, 181, 0.08)',
          color: '#4A7AB5', border: '1px solid rgba(74, 122, 181, 0.2)',
          borderRadius: 10, padding: '8px 18px', fontSize: '0.85rem',
          fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s',
        }}
      >
        Quiz me
      </button>
    )
  }

  return (
    <div style={{
      overflow: 'hidden',
      maxHeight: showQuiz ? 1200 : 0,
      transition: 'max-height 0.4s ease-in-out',
      marginTop: '1rem',
    }}>
      <div style={{
        background: '#FFFFFF',
        border: '1px solid #E2E8F0',
        borderRadius: 14,
        padding: '1.5rem',
        boxShadow: '0 2px 12px rgba(0,0,0,0.04)',
      }}>
        {/* Header */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          marginBottom: '1.25rem',
        }}>
          <h4 style={{
            margin: 0, fontSize: '1rem', fontWeight: 600, color: '#1A202C',
            fontFamily: 'Fraunces, Georgia, serif',
          }}>
            {topic?.name ? `Quiz: ${topic.name}` : 'Quick Quiz'}
          </h4>
          <button
            onClick={handleClose}
            style={{
              background: 'none', border: '1px solid #E2E8F0', borderRadius: 8,
              padding: '4px 12px', color: '#94A3B8', fontSize: '0.8rem',
              cursor: 'pointer',
            }}
          >
            Close Quiz
          </button>
        </div>

        {/* Loading state */}
        {isLoading && (
          <div style={{
            textAlign: 'center', padding: '3rem 1rem',
          }}>
            <Loader2
              size={28}
              color="#4A7AB5"
              style={{ animation: 'quizSpin 1s linear infinite', margin: '0 auto 0.75rem' }}
            />
            <p style={{ color: '#94A3B8', fontSize: '0.9rem', margin: 0 }}>
              Generating quiz questions...
            </p>
            <style>{`
              @keyframes quizSpin {
                from { transform: rotate(0deg); }
                to { transform: rotate(360deg); }
              }
            `}</style>
          </div>
        )}

        {/* Error state */}
        {error && (
          <div style={{ textAlign: 'center', padding: '2rem 1rem' }}>
            <p style={{ color: '#E05252', fontSize: '0.9rem', marginBottom: '1rem' }}>{error}</p>
            <button
              onClick={handleGenerate}
              style={{
                background: '#4A7AB5', color: '#FFFFFF', border: 'none',
                borderRadius: 8, padding: '8px 18px', fontSize: '0.85rem',
                cursor: 'pointer',
              }}
            >
              Try again
            </button>
          </div>
        )}

        {/* Results summary */}
        {allAnswered && isLastQuestion && isAnswered && (
          <div style={{
            background: '#F7FAFC', borderRadius: 12,
            padding: '1.25rem', marginBottom: '1.25rem', textAlign: 'center',
          }}>
            <p style={{
              fontSize: '1.15rem', fontWeight: 700, color: '#1A202C', margin: '0 0 0.25rem',
              fontFamily: 'Fraunces, Georgia, serif',
            }}>
              You got {correctCount}/{questions.length} correct
            </p>
            <p style={{ color: '#4A5568', fontSize: '0.85rem', margin: 0 }}>
              {correctCount === questions.length
                ? 'Perfect score! You nailed it.'
                : correctCount >= questions.length * 0.75
                ? 'Great job! Almost there.'
                : correctCount >= questions.length * 0.5
                ? 'Good effort. Review the explanations below.'
                : 'Keep studying. You\'ll get there!'}
            </p>
          </div>
        )}

        {/* Question */}
        {quiz && question && !isLoading && (
          <div>
            {/* Progress */}
            <div style={{
              display: 'flex', gap: 4, marginBottom: '1rem',
            }}>
              {questions.map((_, i) => (
                <div key={i} style={{
                  flex: 1, height: 3, borderRadius: 2,
                  background: i === currentQ
                    ? '#4A7AB5'
                    : answers.has(i)
                    ? (answers.get(i) === questions[i].correct ? '#4CAF8A' : '#E05252')
                    : '#E2E8F0',
                  transition: 'background 0.3s',
                }} />
              ))}
            </div>

            <p style={{
              color: '#94A3B8', fontSize: '0.75rem', marginBottom: '0.5rem',
              fontWeight: 500,
            }}>
              Question {currentQ + 1} of {questions.length}
            </p>

            <p style={{
              color: '#1A202C', fontSize: '0.95rem', fontWeight: 500,
              lineHeight: 1.6, marginBottom: '1rem',
            }}>
              {question.question}
            </p>

            {/* Options */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {question.options.map((option, oi) => (
                <button
                  key={oi}
                  onClick={() => handleSelectAnswer(oi)}
                  style={getOptionStyle(oi)}
                >
                  <span style={{
                    flexShrink: 0, width: 22, height: 22, borderRadius: '50%',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '0.7rem', fontWeight: 600,
                    background: isAnswered && oi === question.correct
                      ? '#4CAF8A'
                      : isAnswered && oi === selectedAnswer && oi !== question.correct
                      ? '#E05252'
                      : '#E2E8F0',
                    color: isAnswered && (oi === question.correct || oi === selectedAnswer)
                      ? '#FFFFFF'
                      : '#4A5568',
                    transition: 'all 0.2s',
                  }}>
                    {isAnswered && oi === question.correct
                      ? <CheckCircle size={14} />
                      : isAnswered && oi === selectedAnswer && oi !== question.correct
                      ? <XCircle size={14} />
                      : String.fromCharCode(65 + oi)}
                  </span>
                  <span>{option}</span>
                </button>
              ))}
            </div>

            {/* Explanation */}
            {isAnswered && question.explanation && (
              <div style={{
                marginTop: '1rem',
                borderLeft: '3px solid #4CAF8A',
                padding: '10px 14px',
                background: 'rgba(76, 175, 138, 0.04)',
                borderRadius: '0 8px 8px 0',
              }}>
                <p style={{
                  color: '#4A5568', fontSize: '0.85rem', lineHeight: 1.6, margin: 0,
                }}>
                  {question.explanation}
                </p>
              </div>
            )}

            {/* Next button */}
            {isAnswered && !isLastQuestion && (
              <div style={{ marginTop: '1rem', textAlign: 'right' }}>
                <button
                  onClick={handleNext}
                  style={{
                    background: '#4A7AB5', color: '#FFFFFF', border: 'none',
                    borderRadius: 8, padding: '8px 20px', fontSize: '0.85rem',
                    fontWeight: 600, cursor: 'pointer', transition: 'background 0.2s',
                  }}
                >
                  Next question
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
