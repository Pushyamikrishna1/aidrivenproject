const express = require("express")
const fs = require("fs")
const cors = require("cors")
const tf = require("@tensorflow/tfjs")

const app = express()

app.use(cors())
app.use(express.static("public"))
app.use(express.json()) // Add JSON parsing for POST requests

function readData(file){
return JSON.parse(fs.readFileSync(`data/${file}`))
}

/* hospitals */

app.get("/hospitals",(req,res)=>{
res.json(readData("hospitals.json"))
})

/* ambulances */

app.get("/ambulances",(req,res)=>{
res.json(readData("ambulances.json"))
})

/* doctors */

app.get("/doctors",(req,res)=>{
res.json(readData("doctors.json"))
})

/* patients */

app.get("/patients",(req,res)=>{
res.json(readData("patients.json"))
})

/* FIRST AID SMART SEARCH */

app.get("/firstaid/:query",(req,res)=>{

let query=req.params.query.toLowerCase()

let diseases=readData("diseases.json")

let result=null

for(let d of diseases){

for(let k of d.keywords){

if(query.includes(k)){
result=d
break
}

}

if(result) break
}

if(result){
res.json(result)
}
else{
res.json({
name:"Unknown condition",
cause:"Unable to detect disease",
precaution:"Consult doctor",
tablets:"Consult doctor",
doctor:"Doctor recommended",
firstaid:"Provide basic care and seek medical help"
})
}

})

/* MACHINE LEARNING DISEASE PREDICTION */

// Create and train a simple ML model
async function createMLModel() {
  // Define symptoms vocabulary
  const symptoms = ['fever', 'headache', 'cough', 'cold', 'migraine', 'burn', 'cut', 'vomiting', 'diarrhea']
  
  // Training data: [symptoms vector] -> disease index
  const trainingData = [
    // fever: [1,0,0,0,0,0,0,0,0] -> 1
    {input: [1,0,0,0,0,0,0,0,0], output: [0,1,0,0]},
    // headache: [0,1,0,0,0,0,0,0,0] -> 0 (migraine)
    {input: [0,1,0,0,0,0,0,0,0], output: [1,0,0,0]},
    // cough + cold: [0,0,1,1,0,0,0,0,0] -> 2 (cold)
    {input: [0,0,1,1,0,0,0,0,0], output: [0,0,1,0]},
    // burn: [0,0,0,0,0,1,0,0,0] -> 3 (burn)
    {input: [0,0,0,0,0,1,0,0,0], output: [0,0,0,1]},
    // Add more training examples...
    {input: [1,1,0,0,0,0,0,0,0], output: [0,1,0,0]}, // fever + headache -> fever
  ]
  
  const diseases = ['migraine', 'fever', 'cold', 'burn']
  
  // Create model
  const model = tf.sequential()
  model.add(tf.layers.dense({inputShape: [9], units: 16, activation: 'relu'}))
  model.add(tf.layers.dense({units: 4, activation: 'softmax'}))
  
  model.compile({optimizer: 'adam', loss: 'categoricalCrossentropy', metrics: ['accuracy']})
  
  // Prepare training tensors
  const inputs = tf.tensor2d(trainingData.map(d => d.input))
  const outputs = tf.tensor2d(trainingData.map(d => d.output))
  
  // Train model
  await model.fit(inputs, outputs, {epochs: 100, verbose: 0})
  
  return {model, symptoms, diseases}
}

// Initialize model
let mlModel = null
createMLModel().then(result => {
  mlModel = result
  console.log("ML model trained successfully")
})

// ML Prediction endpoint
app.post("/predict-disease-ml", async (req, res) => {
  if (!mlModel) {
    return res.status(500).json({error: "ML model not ready"})
  }
  
  const { symptoms: userSymptoms } = req.body // array of symptom strings
  
  // Convert user symptoms to vector
  const symptomVector = mlModel.symptoms.map(s => userSymptoms.includes(s) ? 1 : 0)
  
  // Make prediction
  const inputTensor = tf.tensor2d([symptomVector])
  const prediction = mlModel.model.predict(inputTensor)
  const probabilities = await prediction.data()
  
  // Get top prediction
  const maxIndex = probabilities.indexOf(Math.max(...probabilities))
  const predictedDisease = mlModel.diseases[maxIndex]
  const confidence = probabilities[maxIndex]
  
  // Get disease details
  const diseases = readData("diseases.json")
  const diseaseInfo = diseases.find(d => d.name.toLowerCase() === predictedDisease.toLowerCase()) || {
    name: predictedDisease,
    cause: "Predicted by ML model",
    precaution: "Consult doctor",
    tablets: "As prescribed",
    doctor: "Recommended",
    firstaid: "Seek medical attention"
  }
  
  res.json({
    prediction: predictedDisease,
    confidence: confidence,
    symptoms: userSymptoms,
    details: diseaseInfo
  })
})

app.listen(3000,()=>{

console.log("Server running on http://localhost:3000")
})