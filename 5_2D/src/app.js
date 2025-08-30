// Enhanced Todo List DApp
// This file manages interaction between the frontend and the deployed TodoList smart contract
// using Web3.js. It handles initialization, rendering, task management, and event binding.

const App = {
  web3Provider: null,   // Ethereum provider (MetaMask or local)
  contracts: {},        // Placeholder for contract references
  account: null,        // User’s Ethereum account
  tasks: [],            // All tasks loaded from the contract
  filteredTasks: [],    // Tasks after applying filters (status/priority/sorting)

  // Entry point - initializes the DApp
  init: async function() {
    console.log('Initializing DApp...')
    await App.initWeb3()       // Connect to Web3 provider (MetaMask/Ganache)
    await App.initContract()   // Load and connect to deployed contract
    await App.render()         // Render account and task data
    App.bindEvents()           // Attach UI event listeners
  },

  // Initializes Web3 provider (MetaMask or fallback)
  initWeb3: async function() {
    if (window.ethereum) {
      App.web3Provider = window.ethereum
      try {
        await window.ethereum.request({ method: 'eth_requestAccounts' })
        console.log('Connected to MetaMask')
      } catch (error) {
        console.error('User denied account access')
      }
    } else if (window.web3) {
      App.web3Provider = window.web3.currentProvider
    } else {
      // Default to local Ganache blockchain
      App.web3Provider = new Web3.providers.HttpProvider('http://localhost:7545')
      console.log('Using local provider')
    }
    window.web3 = new Web3(App.web3Provider)
  },

  // Loads contract ABI and connects to deployed instance
  initContract: async function() {
    try {
      const response = await fetch('TodoList.json') // Load contract ABI
      if (!response.ok) throw new Error('Contract not found')
      const todoListArtifact = await response.json()

      // Get network ID and deployed contract address
      const networkId = await web3.eth.net.getId()
      const deployedNetwork = todoListArtifact.networks[networkId]

      if (deployedNetwork) {
        App.todoListInstance = new web3.eth.Contract(
          todoListArtifact.abi,
          deployedNetwork.address
        )
        console.log('Contract loaded:', deployedNetwork.address)
      } else {
        throw new Error('Contract not deployed on current network')
      }
    } catch (error) {
      console.error('Contract loading failed:', error)
      App.showSetupInstructions()
    }
  },

  // Renders account info and loads tasks
  render: async function() {
    const accounts = await web3.eth.getAccounts()
    App.account = accounts[0]
    document.getElementById('account').textContent = App.account || 'No account connected'

    // Set default due date = tomorrow 23:59
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    tomorrow.setHours(23, 59, 0, 0)
    document.getElementById('dueDate').value = tomorrow.toISOString().slice(0, 16)

    await App.loadTasks() // Load existing tasks
  },

  // Fetches tasks from the blockchain
  loadTasks: async function() {
    if (!App.todoListInstance) return
    try {
      App.setLoading(true)
      const taskCount = await App.todoListInstance.methods.taskCount().call()
      App.tasks = []

      // Load each task by ID
      for (let i = 1; i <= taskCount; i++) {
        const task = await App.todoListInstance.methods.tasks(i).call()
        const isOverdue = await App.todoListInstance.methods.isTaskOverdue(i).call()

        App.tasks.push({
          id: parseInt(task.id),
          content: task.content,
          completed: task.completed,
          dueDate: new Date(parseInt(task.dueDate) * 1000),
          priority: parseInt(task.priority),
          createdAt: new Date(parseInt(task.createdAt) * 1000),
          isOverdue: isOverdue
        })
      }

      App.applyFilters()
      App.setLoading(false)
    } catch (error) {
      console.error('Error loading tasks:', error)
      App.setLoading(false)
    }
  },

  // Applies filtering and sorting
  applyFilters: function() {
    const statusFilter = document.getElementById('statusFilter').value
    const priorityFilter = document.getElementById('priorityFilter').value
    const sortBy = document.getElementById('sortBy').value

    App.filteredTasks = App.tasks.filter(task => {
      if (statusFilter === 'completed' && !task.completed) return false
      if (statusFilter === 'pending' && task.completed) return false
      if (statusFilter === 'overdue' && (!task.isOverdue || task.completed)) return false
      if (priorityFilter !== 'all' && task.priority !== parseInt(priorityFilter)) return false
      return true
    })

    // Sorting rules
    App.filteredTasks.sort((a, b) => {
      switch (sortBy) {
        case 'dueDate': return a.dueDate - b.dueDate
        case 'priority': return b.priority - a.priority
        case 'created':
        default: return a.createdAt - b.createdAt
      }
    })

    App.displayTasks()
  },

  // Displays tasks on the page
  displayTasks: function() {
    const taskList = document.getElementById('taskList')
    taskList.innerHTML = ''
    if (App.filteredTasks.length === 0) {
      taskList.innerHTML = '<div class="alert alert-info text-center">No tasks match the current filters.</div>'
      return
    }
    App.filteredTasks.forEach(task => {
      const taskElement = App.createTaskElement(task)
      taskList.appendChild(taskElement)
    })
  },

  // Creates task DOM element
  createTaskElement: function(task) {
    const taskDiv = document.createElement('div')
    taskDiv.className = `task-item ${App.getPriorityClass(task.priority)}`
    if (task.isOverdue && !task.completed) taskDiv.classList.add('overdue')

    taskDiv.innerHTML = `
      <div class="d-flex justify-content-between align-items-start">
        <div class="flex-grow-1">
          <div class="d-flex align-items-center mb-2">
            <input class="form-check-input mr-2" type="checkbox" ${task.completed ? 'checked' : ''} 
                   onchange="App.toggleTask(${task.id}, this)">
            <span class="font-weight-bold ${task.completed ? 'task-completed' : ''}">${task.content}</span>
            <span class="badge badge-${App.getPriorityBadgeClass(task.priority)} ml-2">${App.getPriorityText(task.priority)}</span>
          </div>
          <div class="due-date">${App.formatDueDate(task.dueDate, task.isOverdue)}</div>
        </div>
        <small class="text-muted">
          Created: ${task.createdAt.toLocaleDateString()} ${task.createdAt.toLocaleTimeString()}
        </small>
      </div>
    `
    return taskDiv
  },

  // Handles creation of a new task
  createTask: async function() {
    if (!App.todoListInstance) {
      alert('Contract not loaded')
      return
    }
    const content = document.getElementById('content').value
    const dueDateStr = document.getElementById('dueDate').value
    const priority = parseInt(document.getElementById('priority').value)
    if (!content || !dueDateStr) {
      alert('Please fill in all fields')
      return
    }
    const dueDate = Math.floor(new Date(dueDateStr).getTime() / 1000)

    try {
      App.setLoading(true)
      await App.todoListInstance.methods.createTask(content, dueDate, priority).send({ from: App.account })

      // Reset form
      document.getElementById('content').value = ''
      document.getElementById('priority').value = '1'
      const tomorrow = new Date()
      tomorrow.setDate(tomorrow.getDate() + 1)
      tomorrow.setHours(23, 59, 0, 0)
      document.getElementById('dueDate').value = tomorrow.toISOString().slice(0, 16)

      await App.loadTasks()
    } catch (error) {
      console.error('Error creating task:', error)
      alert('Error creating task')
      App.setLoading(false)
    }
  },

  // Toggles completion status
  toggleTask: async function(taskId, checkbox) {
    if (!App.todoListInstance) return
    try {
      App.setLoading(true)
      await App.todoListInstance.methods.toggleCompleted(taskId).send({ from: App.account })
      await App.loadTasks()
    } catch (error) {
      console.error('Error toggling task:', error)
      checkbox.checked = !checkbox.checked // Revert checkbox
      alert('Error updating task')
      App.setLoading(false)
    }
  },

  // Attach event listeners
  bindEvents: function() {
    document.getElementById('taskForm').addEventListener('submit', function(e) {
      e.preventDefault()
      App.createTask()
    })
    document.getElementById('statusFilter').addEventListener('change', App.applyFilters)
    document.getElementById('priorityFilter').addEventListener('change', App.applyFilters)
    document.getElementById('sortBy').addEventListener('change', App.applyFilters)
    document.getElementById('resetFiltersBtn').addEventListener('click', App.resetFilters)
  },

  // Reset filters to default
  resetFilters: function() {
    document.getElementById('statusFilter').value = 'all'
    document.getElementById('priorityFilter').value = 'all'
    document.getElementById('sortBy').value = 'created'
    App.applyFilters()
  },

  // Loading indicator control
  setLoading: function(loading) {
    const loader = document.getElementById('loading')
    const addBtn = document.getElementById('addTaskBtn')
    if (loading) {
      loader.style.display = 'block'
      addBtn.disabled = true
    } else {
      loader.style.display = 'none'
      addBtn.disabled = false
    }
  },

  // Setup instructions if contract not found
  showSetupInstructions: function() {
    document.getElementById('taskList').innerHTML = `
      <div class="alert alert-warning">
        <h5>⚙️ Setup Required</h5>
        <p><strong>To use this DApp:</strong></p>
        <ol>
          <li>Start Ganache: <code>ganache-cli --port 7545</code></li>
          <li>Deploy contract: <code>truffle compile && truffle migrate --reset</code></li>
          <li>Copy ABI: <code>cp build/contracts/TodoList.json ./</code></li>
          <li>Refresh this page</li>
        </ol>
      </div>
    `
  },

  // Priority helpers
  getPriorityClass: function(priority) {
    const classes = ['priority-low', 'priority-medium', 'priority-high']
    return classes[priority] || classes[0]
  },
  getPriorityText: function(priority) {
    const texts = ['LOW', 'MEDIUM', 'HIGH']
    return texts[priority] || texts[0]
  },
  getPriorityBadgeClass: function(priority) {
    const classes = ['success', 'warning', 'danger']
    return classes[priority] || classes[0]
  },

  // Formats due date with contextual labels
  formatDueDate: function(dueDate, isOverdue) {
    const now = new Date()
    const timeDiff = dueDate.getTime() - now.getTime()
    const daysDiff = Math.ceil(timeDiff / (1000 * 3600 * 24))

    let dueDateText = `Due: ${dueDate.toLocaleDateString()} ${dueDate.toLocaleTimeString()}`
    if (isOverdue) {
      dueDateText += ' <span class="badge badge-danger">OVERDUE</span>'
    } else if (daysDiff === 0) {
      dueDateText += ' <span class="badge badge-warning">DUE TODAY</span>'
    } else if (daysDiff === 1) {
      dueDateText += ' <span class="badge badge-info">DUE TOMORROW</span>'
    } else if (daysDiff > 0 && daysDiff <= 3) {
      dueDateText += ` <span class="badge badge-secondary">DUE IN ${daysDiff} DAYS</span>`
    }
    return dueDateText
  }
}

// Run App when DOM is loaded
$(document).ready(function() {
  App.init()
})
