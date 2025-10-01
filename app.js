
import React, { useEffect, useState, createContext, useContext, useMemo } from 'react';
import { Text, View, FlatList, TouchableOpacity, TextInput, Button, Alert, StyleSheet, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';


import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  onSnapshot,
  addDoc,
  deleteDoc,
  query,
  orderBy,
  serverTimestamp
} from 'firebase/firestore';

// ----- FIREBASE CONFIG - REPLACE WITH YOURS -----
const firebaseConfig = {
  apiKey: "AIzaSyClRIdgemymqbB69Y40fjum57yVxpEVsyo",
  authDomain: "linkupfirebase.firebaseapp.com",
  projectId: "linkupfirebase",
  storageBucket: "linkupfirebase.firebasestorage.app",
  messagingSenderId:"386019354494",
  appId: "1:386019354494:web:b5e777128723a1072ff52f"
};


const app = initializeApp(firebaseConfig);
const db = getFirestore(app);


const SelectedProjectContext = createContext();
export function useSelectedProject() {
  return useContext(SelectedProjectContext);
}

function SelectedProjectProvider({ children }) {
  const [selectedProject, setSelectedProject] = useState(null);
  const value = useMemo(() => ({ selectedProject, setSelectedProject }), [selectedProject]);
  return (
    <SelectedProjectContext.Provider value={value}>
      {children}
    </SelectedProjectContext.Provider>
  );
}


function ProjectsScreen({ navigation }) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {

    const projectsRef = collection(db, 'projects');
    const unsubProjects = onSnapshot(projectsRef, (snapshot) => {
      const docs = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setProjects(docs);
      setLoading(false);
    }, (err) => {
      console.error('Projects onSnapshot error', err);
      setLoading(false);
    });

    return () => unsubProjects();
  }, []);

  
  useEffect(() => {
    const unsubscribes = [];
    const projectCounts = {};

    projects.forEach((p) => {
      const tasksRef = collection(db, 'projects', p.id, 'tasks');
      const unsub = onSnapshot(tasksRef, (snap) => {
        projectCounts[p.id] = snap.size;
        setProjects((prev) => prev.map((pr) => (pr.id === p.id ? { ...pr, tasksCount: projectCounts[p.id] } : pr)));
      }, (err) => console.error('tasks count error', err));
      unsubscribes.push(unsub);
    });

    return () => unsubscribes.forEach((u) => u());
  }, [projects.map(p => p.id).join(',')]);

  const { setSelectedProject } = useSelectedProject();

  const onPressProject = (project) => {
    
    setSelectedProject(project);
    navigation.navigate('Tasks', { projectId: project.id });
  };

  if (loading) return (
    <View style={styles.center}><ActivityIndicator size="large" /></View>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={projects}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.projectItem} onPress={() => onPressProject(item)}>
            <Text style={styles.projectName}>{item.name || '(no name)'}</Text>
            <Text style={styles.projectTasks}>{(item.tasksCount ?? 0) + ' tasks'}</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={() => (
          <View style={styles.center}><Text>No projects found.</Text></View>
        )}
      />
    </View>
  );
}


function TasksScreen({ route, navigation }) {
  const { selectedProject, setSelectedProject } = useSelectedProject();
  const [project, setProject] = useState(selectedProject);
  const [tasks, setTasks] = useState([]);
  const [newTaskText, setNewTaskText] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const projectId = route?.params?.projectId ?? project?.id;
    if (!projectId) {
      // nothing selected - go back
      navigation.navigate('ProjectsTab');
      return;
    }

   
    const projectDocRef = doc(db, 'projects', projectId);
    const unsubProjectDoc = onSnapshot(projectDocRef, (snap) => {
      if (!snap.exists()) {
       
        Alert.alert('Project deleted', 'This project was removed. Returning to Projects list.');
        setSelectedProject(null);
        navigation.navigate('ProjectsTab');
      } else {
        const data = { id: snap.id, ...snap.data() };
        setProject(data);
        setSelectedProject(data); 
      }
    }, (err) => console.error('project doc onSnapshot error', err));

   
    const tasksRef = collection(db, 'projects', projectId, 'tasks');
    const tasksQuery = query(tasksRef, orderBy('createdAt'));
    const unsubTasks = onSnapshot(tasksQuery, (snap) => {
      const t = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setTasks(t);
      setLoading(false);
    }, (err) => {
      console.error('tasks onSnapshot error', err);
      setLoading(false);
    });

    return () => {
      unsubProjectDoc();
      unsubTasks();
    };
  }, [route?.params?.projectId]);

  const addTask = async () => {
    if (!newTaskText.trim()) return;
    try {
      const projectId = project.id;
      await addDoc(collection(db, 'projects', projectId, 'tasks'), {
        text: newTaskText.trim(),
        createdAt: serverTimestamp()
      });
      setNewTaskText('');
    } catch (err) {
      console.error('addTask error', err);
      Alert.alert('Error', 'Could not add task');
    }
  };

  const onDeleteTask = async (taskId) => {
    try {
      await deleteDoc(doc(db, 'projects', project.id, 'tasks', taskId));
    } catch (err) {
      console.error('deleteTask error', err);
      Alert.alert('Error', 'Could not delete task');
    }
  };

  if (loading) return (
    <View style={styles.center}><ActivityIndicator size="large" /></View>
  );

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>{project?.name ?? 'Project'}</Text>

      {tasks.length === 0 ? (
        <View style={styles.center}><Text>No tasks found for this project.</Text></View>
      ) : (
        <FlatList
          data={tasks}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View style={styles.taskItem}>
              <Text style={styles.taskText}>{item.text}</Text>
              <Button title="Delete" onPress={() => onDeleteTask(item.id)} />
            </View>
          )}
        />
      )}

      <View style={styles.addTaskRow}>
        <TextInput
          placeholder="New task"
          value={newTaskText}
          onChangeText={setNewTaskText}
          style={styles.input}
        />
        <Button title="Add" onPress={addTask} />
      </View>
    </View>
  );
}


const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function Tabs() {
  return (
    <Tab.Navigator screenOptions={{ headerShown: false }}>
      <Tab.Screen name="ProjectsTab" component={ProjectsScreen} options={{ title: 'Projects' }} />
    </Tab.Navigator>
  );
}

export default function App() {
  return (
    <SelectedProjectProvider>
      <NavigationContainer>
        <Stack.Navigator>
          <Stack.Screen name="HomeTabs" component={Tabs} options={{ headerShown: false }} />
          <Stack.Screen name="Tasks" component={TasksScreen} options={{ title: 'Tasks' }} />
        </Stack.Navigator>
      </NavigationContainer>
    </SelectedProjectProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  projectItem: { padding: 12, borderBottomWidth: 1, borderColor: '#eee', flexDirection: 'row', justifyContent: 'space-between' },
  projectName: { fontSize: 16 },
  projectTasks: { color: '#666' },
  heading: { fontSize: 20, fontWeight: '600', marginBottom: 12 },
  taskItem: { padding: 12, borderBottomWidth: 1, borderColor: '#eee', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  taskText: { flex: 1 },
  addTaskRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  input: { flex: 1, borderWidth: 1, borderColor: '#ccc', borderRadius: 6, padding: 8, marginRight: 8 }
});
