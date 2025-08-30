pragma solidity ^0.5.0;

contract TodoList {
  uint public taskCount = 0;
  
  // Priority levels
  enum Priority { LOW, MEDIUM, HIGH }

  struct Task {
    uint id;
    string content;
    bool completed;
    uint256 dueDate;    // Unix timestamp for due date
    Priority priority;   // Task priority
    uint256 createdAt;  // Creation timestamp
  }

  mapping(uint => Task) public tasks;

  event TaskCreated(
    uint id,
    string content,
    bool completed,
    uint256 dueDate,
    Priority priority,
    uint256 createdAt
  );

  event TaskCompleted(
    uint id,
    bool completed
  );

  constructor() public {
    createTask("Check out dappuniversity.com", block.timestamp + 86400, Priority.MEDIUM); // Due in 1 day, medium priority
  }

  function createTask(string memory _content, uint256 _dueDate, Priority _priority) public {
    require(_dueDate > block.timestamp, "Due date must be in the future");
    
    taskCount++;
    tasks[taskCount] = Task(taskCount, _content, false, _dueDate, _priority, block.timestamp);
    emit TaskCreated(taskCount, _content, false, _dueDate, _priority, block.timestamp);
  }

  function toggleCompleted(uint _id) public {
    require(_id > 0 && _id <= taskCount, "Task does not exist");
    
    Task memory _task = tasks[_id];
    _task.completed = !_task.completed;
    tasks[_id] = _task;
    emit TaskCompleted(_id, _task.completed);
  }

  // Helper function to get task details (useful for frontend)
  function getTask(uint _id) public view returns (
    uint id,
    string memory content,
    bool completed,
    uint256 dueDate,
    Priority priority,
    uint256 createdAt
  ) {
    require(_id > 0 && _id <= taskCount, "Task does not exist");
    
    Task memory task = tasks[_id];
    return (task.id, task.content, task.completed, task.dueDate, task.priority, task.createdAt);
  }

  // Check if task is overdue
  function isTaskOverdue(uint _id) public view returns (bool) {
    require(_id > 0 && _id <= taskCount, "Task does not exist");
    
    Task memory task = tasks[_id];
    return (!task.completed && task.dueDate < block.timestamp);
  }

  // Get all task IDs for easier frontend iteration
  function getAllTaskIds() public view returns (uint[] memory) {
    uint[] memory taskIds = new uint[](taskCount);
    for (uint i = 1; i <= taskCount; i++) {
      taskIds[i-1] = i;
    }
    return taskIds;
  }
}